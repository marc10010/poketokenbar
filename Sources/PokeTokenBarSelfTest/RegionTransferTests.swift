import Foundation
import PokeTokenBarCore

@MainActor
enum RegionTransferTests: TestSuite {
    static let suiteName = "Barco entre regiones"

    static let tests: [(String, () throws -> Void)] = [
        ("la liga sola no abre la región 2", testLeagueAloneIsNotEnough),
        ("solo cuentan las especies de la región 1", testOnlyPreviousRegionCounts),
        ("la última especie abre la región y se celebra", testLastSpeciesOpensTheRegion),
        ("el Alto Mando se puede ganar sin el requisito", testLeagueIsPlayableWithoutTheGate),
        ("a quien ya la tenía abierta no se le cierra", testGrandfatheredSavesKeepKanto),
        ("las zonas salen en orden de desbloqueo", testZonesAreOrderedByUnlock),
        ("Hoenn va detrás sin mover las zonas de antes", testHoennGoesAfterWithoutMovingTheRest),
        ("con tres regiones, el barco a la tercera cuenta la segunda", testThirdRegionCountsTheSecond),
    ]

    private static let dex = Pokedex.shared

    private static func makeStore(seed: UInt64 = 12) -> GameStore {
        GameStore(
            file: StateFileStore(url: TemporaryFiles.uniqueDirectory().appendingPathComponent("state.json")),
            rng: SeededRandomProvider(seed: seed)
        )
    }

    /// Catálogos con una tercera región de mentira: los 8 gimnasios de Johto
    /// copiados como "hoenn", Johto abriéndola y el título en una liga nueva.
    private static func threeRegionStore() throws -> GameStore {
        func objects<T: Encodable>(_ items: [T]) throws -> [[String: Any]] {
            try (JSONSerialization.jsonObject(with: JSONEncoder().encode(items)) as? [[String: Any]]) ?? []
        }
        var gyms = try objects(GymCatalog.shared.all)
        for var gym in gyms where gym["region"] as? String == "johto" {
            gym["id"] = "hoenn-\(gym["id"] ?? "")"
            gym["region"] = "hoenn"
            gym["order"] = (gym["order"] as? Int ?? 0) + 8
            gyms.append(gym)
        }
        var leagues = try objects(LeagueCatalog.shared.all)
        var final = try unwrap(leagues.last)
        leagues[leagues.count - 1]["reward"] = "hoenn"
        final["id"] = "hoenn"
        final["requiredMedals"] = 24
        leagues.append(final)

        func data(_ key: String, _ items: [[String: Any]]) throws -> Data {
            try JSONSerialization.data(withJSONObject: ["schemaVersion": 1, "source": "test", key: items])
        }
        return GameStore(
            gymCatalog: try GymCatalog(data: data("gyms", gyms)),
            leagueCatalog: try LeagueCatalog(data: data("leagues", leagues)),
            file: StateFileStore(url: TemporaryFiles.uniqueDirectory().appendingPathComponent("state.json")),
            rng: SeededRandomProvider(seed: 12)
        )
    }

    static func testThirdRegionCountsTheSecond() throws {
        let store = try threeRegionStore()
        expectEqual(store.gymCatalog.regions, ["kanto", "johto", "hoenn"])
        store.chooseStarter(speciesID: 7)
        store.debugOpenRegion("johto")
        store.debugWinLeague("johto")
        for id in kantoIDs(150) { store.debugRegister(speciesID: id) }

        let transfer = try unwrap(store.transfer(to: "hoenn"))
        expectEqual(transfer.from, "johto", "el barco a Hoenn sale de Johto")
        expectFalse(transfer.isOpen, "150 de Kanto no valen para ir a Hoenn")
        expectFalse(store.isOpen(region: "hoenn"))

        for id in dex.all.filter({ $0.homeRegion == "Johto" }).prefix(GameRules.regionTransferSpecies).map(\.id) {
            store.debugRegister(speciesID: id)
        }
        expectTrue(store.isOpen(region: "hoenn"), "con las de Johto, sí")
        expectNil(store.transfer(to: "kanto"), "a la primera no se llega en barco")
    }

    private static func kantoIDs(_ count: Int) -> [Int] {
        dex.all.filter { $0.homeRegion == "Kanto" }.map(\.id).sorted().prefix(count).map { $0 }
    }

    private static func ready(seed: UInt64 = 12) -> GameStore {
        let store = makeStore(seed: seed)
        store.chooseStarter(speciesID: 7)
        store.debugDefeatGyms(upTo: 8)
        return store
    }

    static func testLeagueAloneIsNotEnough() throws {
        let store = ready()
        store.debugWinLeague("kanto")
        let transfer = try unwrap(store.transfer(to: "johto"))
        expectTrue(transfer.leagueWon)
        expectTrue(!transfer.isOpen, "falta la Pokédex")
        expectEqual(transfer.required, GameRules.regionTransferSpecies)
        expectEqual(transfer.missingSpecies, GameRules.regionTransferSpecies - transfer.registered)
        expectTrue(!store.openRegions.contains("johto"))
        expectEqual(store.nextGym, nil, "y el noveno gimnasio sigue esperando")
    }

    /// Antes de Kanto ya se ven 48 especies de Kanto en las rutas de Johto, así
    /// que contar cualquiera haría el requisito trivial.
    static func testOnlyPreviousRegionCounts() throws {
        let store = ready()
        store.debugWinLeague("kanto")
        for id in dex.all.filter({ $0.homeRegion == "Johto" }).prefix(90).map(\.id) {
            store.debugRegister(speciesID: id)
        }
        expectTrue(!store.openRegions.contains("johto"), "90 de Johto no valen para el barco")
        expectEqual(store.registeredSpecies(of: "kanto"), 1, "solo el inicial, Squirtle")

        for id in kantoIDs(GameRules.regionTransferSpecies) { store.debugRegister(speciesID: id) }
        expectTrue(store.openRegions.contains("johto"))
    }

    /// El requisito hace que el salto de región pueda llegar **en una captura**,
    /// no solo ganando un combate. Es el pago de coleccionar.
    static func testLastSpeciesOpensTheRegion() throws {
        let store = ready()
        store.debugWinLeague("kanto")
        let ids = kantoIDs(GameRules.regionTransferSpecies)
        for id in ids.dropLast() { store.debugRegister(speciesID: id) }
        store.flush()
        expectTrue(!store.openRegions.contains("johto"), "con una menos, no")
        expectEqual(store.lastRegion?.region, nil)

        store.debugRegister(speciesID: try unwrap(ids.last))
        store.flush()
        expectTrue(store.openRegions.contains("johto"))
        expectEqual(store.lastRegion?.region, "johto", "y se celebra")
        expectEqual(store.lastRegion?.registered, GameRules.regionTransferSpecies)

        store.dismissRegionCelebration()
        expectEqual(store.lastRegion?.region, nil)

        // Una sola vez: la fiesta no se repite en cada guardado.
        store.flush()
        expectEqual(store.lastRegion?.region, nil, "no se vuelve a celebrar")
    }

    static func testLeagueIsPlayableWithoutTheGate() throws {
        let store = ready()
        expectTrue(store.availability(of: try unwrap(store.leagueCatalog["kanto"])).isAvailable, "con 8 medallas se puede retar")
        expectTrue(store.startLeague("kanto"), "el requisito no bloquea el contenido, solo el barco")
    }

    /// K6: quitarle a alguien un acceso que ya tenía es peor que el problema
    /// que arregla el requisito.
    static func testGrandfatheredSavesKeepKanto() throws {
        let url = TemporaryFiles.uniqueDirectory().appendingPathComponent("state.json")
        let legacy: [String: Any] = [
            "schemaVersion": 7,
            "box": [[
                "id": UUID().uuidString,
                "speciesID": 7,
                "isShiny": false,
                "capturedAt": "2026-09-01T10:00:00Z",
                "capturedAtTotalTokens": 0,
                "evolutionSeed": 3,
                "tokensEarned": 0,
            ]],
            "leagues": ["won": ["kanto"]],
        ]
        try JSONSerialization.data(withJSONObject: legacy).write(to: url)

        let store = GameStore(file: StateFileStore(url: url), rng: SeededRandomProvider(seed: 3))
        expectTrue(store.state.grandfatheredRegions.contains("johto"))
        expectTrue(store.openRegions.contains("johto"), "ya la tenía abierta")
        expectTrue(store.registeredSpecies(of: "kanto") < GameRules.regionTransferSpecies, "y sin llegar al requisito")
        store.flush()
        expectEqual(store.lastRegion?.region, nil, "pero no se celebra algo de hace semanas")
    }

    static func testZonesAreOrderedByUnlock() {
        let order = ZoneCatalog.shared.inUnlockOrder
        expectEqual(Set(order.map(\.id)).count, ZoneCatalog.shared.all.count, "están todas y sin repetir")
        let keys = order.map { ($0.unlock.unlockOrder.0, $0.unlock.unlockOrder.1) }
        expectTrue(
            zip(keys, keys.dropFirst()).allSatisfy { $0 <= $1 },
            "región a región, y en cada una por medallas: \(keys)"
        )
        expectEqual(order.first?.unlock.requiredMedals, 0)
    }

    /// Hoenn se pone detrás sin mover nada: las zonas de Kanto y Johto, las de
    /// Campeón incluidas, conservan su profundidad y con ella su vida.
    static func testHoennGoesAfterWithoutMovingTheRest() {
        let catalog = ZoneCatalog.shared
        let order = catalog.inUnlockOrder
        let firstHoenn = order.firstIndex { $0.region == "hoenn" } ?? order.count
        expectEqual(firstHoenn, 32, "Kanto y Johto ocupan las 32 primeras")
        expectTrue(order[firstHoenn...].allSatisfy { $0.region == "hoenn" }, "y detrás no se cuela nada de antes")
        expectEqual(order.filter(\.unlock.requiresChampion).map { catalog.depth(of: $0) }, [31, 32], "las de Campeón cierran Johto")
        if firstHoenn < order.count {
            expectEqual(catalog.hp(of: order[firstHoenn]), 381_401, "la primera de Hoenn, como en el spec")
        }
    }
}
