import Foundation

/// Un miembro del Alto Mando o un campeón. Es un jefe más: el combate es el
/// mismo que el de un gimnasio, lo que cambia es la recompensa.
public struct LeagueMember: Codable, Hashable, Sendable {
    public let name: String
    public let signatureSpeciesID: Int
    public let order: Int
    public let absorption: Double
    public let hp: [Int]

    public var hpRange: ClosedRange<Int> {
        let low = hp.first ?? 800_000
        let high = hp.count > 1 ? hp[1] : low
        return low...max(low, high)
    }
}

/// Qué abre ganar una liga: una región o el título. En el JSON es el id de
/// la región o `"champion"`, para que una región nueva sea solo datos.
public struct LeagueReward: Codable, Hashable, Sendable {
    /// Región de gimnasios que abre, si abre alguna. La usa la UI para decir
    /// qué hay que ganar para poder retar a los gimnasios de esa región.
    public let opensRegion: String?

    public static let champion = LeagueReward(opensRegion: nil)
    public static func opens(_ region: String) -> LeagueReward { LeagueReward(opensRegion: region) }

    public var isChampion: Bool { opensRegion == nil }

    public var label: String {
        opensRegion.map { "Abre la región de \($0.capitalized)" }
            ?? "Campeón · abre Cueva Celeste y el Monte Plateado"
    }

    public init(from decoder: Decoder) throws {
        let raw = try decoder.singleValueContainer().decode(String.self)
        opensRegion = raw == "champion" ? nil : raw
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        try container.encode(opensRegion ?? "champion")
    }

    private init(opensRegion: String?) {
        self.opensRegion = opensRegion
    }
}

/// Una liga es un **gauntlet**: sus miembros en cadena y sin salvajes entre
/// medias. Abandonar reinicia la tirada, que es lo que significa un gauntlet.
public struct League: Codable, Hashable, Identifiable, Sendable {
    public let id: String
    public let name: String
    public let place: String
    public let requiredMedals: Int
    public let reward: LeagueReward
    public let members: [LeagueMember]

    public func member(at index: Int) -> LeagueMember? {
        members.indices.contains(index) ? members[index] : nil
    }
}

public struct LeagueCatalogFile: Codable, Sendable {
    public let schemaVersion: Int
    public let source: String
    public let leagues: [League]
}

/// Por qué una liga no se puede afrontar todavía.
public enum LeagueAvailability: Hashable, Sendable {
    case available
    case won
    case needsMedals(Int)
    case needsPreviousLeague(String)
    case busy

    public var isAvailable: Bool { self == .available }

    public var reason: String {
        switch self {
        case .available: return "disponible"
        case .won: return "superada"
        case .needsMedals(let count): return "faltan \(count) medallas"
        case .needsPreviousLeague(let name): return "primero \(name)"
        case .busy: return "termina el combate en curso"
        }
    }
}

/// Tirada de liga en curso: qué miembro toca y cómo va.
public struct ActiveLeagueRun: Codable, Hashable, Sendable {
    public let leagueID: String
    public var memberIndex: Int
    public let maxHP: Int
    public var currentHP: Int
    public var tokensSpent: Int
    public let startedAt: Date

    public init(
        leagueID: String,
        memberIndex: Int = 0,
        maxHP: Int,
        currentHP: Int? = nil,
        tokensSpent: Int = 0,
        startedAt: Date = Date()
    ) {
        self.leagueID = leagueID
        self.memberIndex = memberIndex
        self.maxHP = max(1, maxHP)
        self.currentHP = min(max(0, currentHP ?? maxHP), max(1, maxHP))
        self.tokensSpent = tokensSpent
        self.startedAt = startedAt
    }

    public var hpFraction: Double { Double(currentHP) / Double(maxHP) }
}

public struct LeagueProgress: Codable, Hashable, Sendable {
    public var won: [String] = []
    public var current: ActiveLeagueRun?

    public init() {}

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        won = try container.decodeIfPresent([String].self, forKey: .won) ?? []
        current = try container.decodeIfPresent(ActiveLeagueRun.self, forKey: .current)
    }

    public var wonIDs: Set<String> { Set(won) }

    /// Qué región abre cada liga y quién es el campeón ya no se deducen del id
    /// de la liga: eso vivía en el código y se rompió al invertir el orden de
    /// juego. Ahora sale del catálogo (`LeagueReward`), y lo resuelve el store.

    public mutating func award(_ id: String) {
        guard !won.contains(id) else { return }
        won.append(id)
    }
}
