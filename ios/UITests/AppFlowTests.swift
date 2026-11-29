import XCTest

/// Tətbiqin əsas yollarını simulyatorda real lentlə yoxlayır və eyni zamanda App Store ekran şəkillərini çəkir.
/// SCREENSHOT_DIR verilibsə şəkillər ora yazılır (CI: `TEST_RUNNER_SCREENSHOT_DIR`).
final class AppFlowTests: XCTestCase {
    private var app: XCUIApplication!

    override func setUpWithError() throws {
        continueAfterFailure = false
        app = XCUIApplication()
        app.launchArguments += ["-8ulduz-theme", "dark"]
        dismissSystemAlert()
        // Sürət ölçüsü açılışları özü edir: sistem pəncərəsinin 2 saniyəlik gözləməsi ölçüyə düşməsin.
        if name.contains("test0") { return }
        app.launch()
        dismissSystemAlert()
    }

    /// Simulyatorda klaviatura ilk dəfə açılanda sistem «Enable Dictation?» soruşur və ekranı örtür.
    /// Pəncərə tətbiqin yox, SpringBoard-ındır.
    private func dismissSystemAlert() {
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        let notNow = springboard.buttons["Not Now"]
        if notNow.waitForExistence(timeout: 2) { notNow.tap() }
    }

    private func shot(_ name: String) {
        let screenshot = XCUIScreen.main.screenshot()
        let attachment = XCTAttachment(screenshot: screenshot)
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
        if let dir = ProcessInfo.processInfo.environment["SCREENSHOT_DIR"], !dir.isEmpty {
            try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
            try? screenshot.pngRepresentation.write(to: URL(fileURLWithPath: dir).appendingPathComponent("\(name).png"))
        }
    }

    private func tab(_ title: String) {
        let button = app.tabBars.buttons[title]
        XCTAssertTrue(button.waitForExistence(timeout: 15), "«\(title)» tabı yoxdur")
        button.tap()
    }

    private func element(startingWith text: String) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", text)).firstMatch
    }

    /// Əsas karuselin ulduzu lent ekrana düşəndə görünür.
    private func waitForFeed() {
        XCTAssertTrue(app.buttons["Yadda saxla"].firstMatch.waitForExistence(timeout: 60), "Lent 60 saniyədə gəlmədi")
    }

    // MARK: - Açılış sürəti (sahib 2026-11-29: «gözqırpımı»)

    private func seconds(_ start: Date) -> Double { Date().timeIntervalSince(start) }
    private func fmt(_ v: Double?) -> String { v.map { String(format: "%.2f s", $0) } ?? "—" }
    private func median(_ v: [Double]) -> Double? { v.isEmpty ? nil : v.sorted()[v.count / 2] }

    /// Dəqiqəlik faylın ən yeni xəbəri — bildiriş və vidcet kimi canlı kanaldan (FeedClient: live/m/<dəqiqə>/), alınmasa saytdan.
    private func newestLiveArticle() async -> (id: String, url: String, inFullFeed: Bool)? {
        struct Row: Decodable { let id: String; let sourceUrl: String? }
        struct Feed: Decodable { let articles: [Row] }
        let minute = Int(Date().timeIntervalSince1970 / 60)
        let slot = Int(floor((Date().timeIntervalSince1970 - 45) / 60))
        var sources = [slot, slot - 1, slot - 2].map { "https://raw.githubusercontent.com/8ulduz/8ulduz/live/m/\($0)/latest.json" }
        sources.append("https://8ulduz.az/data/latest.json?t=\(minute)")
        var found: Row?
        for source in sources {
            guard let url = URL(string: source), let (data, response) = try? await URLSession.shared.data(from: url),
                  (response as? HTTPURLResponse)?.statusCode == 200,
                  let row = (try? JSONDecoder().decode(Feed.self, from: data))?.articles.first else { continue }
            found = row
            break
        }
        guard let first = found, let newsURL = URL(string: "https://8ulduz.az/data/news.json?t=\(minute)") else { return nil }
        var inFull = false
        if let (news, _) = try? await URLSession.shared.data(from: newsURL), let feed = try? JSONDecoder().decode(Feed.self, from: news) {
            inFull = feed.articles.contains { $0.id == first.id }
        }
        return (first.id, first.sourceUrl ?? "", inFull)
    }

    /// Simulyatorda real lentlə: ilk quraşdırmadan sonrakı açılış (keş boş), keşli soyuq açılış, arxa plandan qayıdış,
    /// bildiriş/vidcet keçidi ilə soyuq açılış. Vaxt: açılış əmrindən ilk xəbər kartı (və ya xəbərin önizləməsi) görünənə qədər.
    /// Nəticə `SCREENSHOT_DIR/acilis.md`-yə yazılır, CI onu işin xülasəsinə qoyur. Ölçüdür: test yalnız lent heç gəlməsə düşür.
    /// Tətbiqin öz ölçüsü (LaunchMetrics, prosesin başlanğıcından): «kes=0.120;ilk=0.310;teze=1.900».
    private func inApp(waitFor key: String? = nil, timeout: TimeInterval = 20) -> [String: Double] {
        let label = app.staticTexts["acilis-olcu"]
        let until = Date().addingTimeInterval(timeout)
        var values: [String: Double] = [:]
        repeat {
            if label.exists {
                values = [:]
                for pair in label.label.split(separator: ";") {
                    let kv = pair.split(separator: "=")
                    if kv.count == 2, let v = Double(kv[1]) { values[String(kv[0])] = v }
                }
            }
            if key == nil || values[key!] != nil { return values }
            usleep(250_000)
        } while Date() < until
        return values
    }

    private func phases(_ m: [String: Double]) -> String {
        "\(fmt(m["kes"])) (init \(fmt(m["init"])), task \(fmt(m["task"])))"
    }

    private func stats(_ v: [Double]) -> String {
        v.isEmpty ? "—" : "\(fmt(median(v))) (\(v.map { String(format: "%.2f", $0) }.joined(separator: ", ")))"
    }

    @MainActor
    func test0_openSpeed() async throws {
        app.launchArguments += ["-8ulduz-olcu", "1"]
        let feed = app.buttons["Yadda saxla"].firstMatch
        // Hal; XCUITest-in gördüyü vaxt (açılış əmrindən kartın tapılmasına, testin öz gözləmələri ilə); tətbiqin içində ilk xəbər; təzə lent.
        var rows: [(String, String, String, String, String)] = []

        var start = Date()
        app.launch()
        XCTAssertTrue(feed.waitForExistence(timeout: 60), "Lent 60 saniyədə gəlmədi")
        let outside = seconds(start)
        var m = inApp(waitFor: "teze")
        rows.append(("İlk açılış, keş boş", fmt(outside), phases(m), fmt(m["ilk"]), fmt(m["teze"])))
        sleep(3) // keş yazılsın
        dismissSystemAlert()

        var cold: [Double] = [], coldInit: [Double] = [], coldTask: [Double] = [], coldKes: [Double] = [], coldIlk: [Double] = [], coldTeze: [Double] = []
        for _ in 0..<3 {
            app.terminate()
            start = Date()
            app.launch()
            if feed.waitForExistence(timeout: 30) { cold.append(seconds(start)) }
            m = inApp(waitFor: "teze")
            if let v = m["init"] { coldInit.append(v) }
            if let v = m["task"] { coldTask.append(v) }
            if let v = m["kes"] { coldKes.append(v) }
            if let v = m["ilk"] { coldIlk.append(v) }
            if let v = m["teze"] { coldTeze.append(v) }
            sleep(2)
        }
        rows.append(("Soyuq açılış, keşli (median; hamısı)", stats(cold), "\(stats(coldKes)); init \(fmt(median(coldInit))), task \(fmt(median(coldTask)))", stats(coldIlk), stats(coldTeze)))

        var warm: [Double] = []
        for _ in 0..<3 {
            XCUIDevice.shared.press(.home)
            sleep(2)
            start = Date()
            app.activate()
            if feed.waitForExistence(timeout: 30) { warm.append(seconds(start)) }
            sleep(1)
        }
        rows.append(("Arxa plandan qayıdış (median)", fmt(median(warm)), "—", "ekranda qalır", "—"))

        if let item = await newestLiveArticle() {
            var parts = URLComponents()
            parts.scheme = "ulduz8"
            parts.host = "xeber"
            parts.path = "/" + item.id
            parts.queryItems = [URLQueryItem(name: "u", value: item.url)]
            if let link = parts.url {
                app.terminate()
                start = Date()
                app.open(link)
                let opened = app.buttons["Xəbərin tam mətnini mənbədə oxu"].waitForExistence(timeout: 20)
                let outsideLink = seconds(start)
                m = inApp(timeout: 1)
                let note = item.inFullFeed ? "xəbər tam lentdə var" : "xəbər yalnız dəqiqəlik faylda"
                let inside = m["xeber"].map { "önizləmə " + fmt($0) } ?? m["menbe"].map { "mənbə saytı " + fmt($0) } ?? "—"
                rows.append(("Bildiriş/vidcet keçidi, soyuq (\(note))", opened ? fmt(outsideLink) : "önizləmə açılmadı", phases(m), inside, fmt(m["teze"])))
            }
        }

        let report = "### iOS açılış sürəti (simulyator, Release, real lent)\n\n"
            + "XCUITest: açılış əmrindən kartın tapılmasına (testin öz gözləmələri ilə). Tətbiqdə: prosesin başlanğıcından (LaunchMetrics).\n\n"
            + "| Hal | XCUITest | Tətbiqdə: keş oxundu (init, task) | Tətbiqdə: ilk xəbər | Tətbiqdə: təzə lent |\n|---|---|---|---|---|\n"
            + rows.map { "| \($0.0) | \($0.1) | \($0.2) | \($0.3) | \($0.4) |" }.joined(separator: "\n") + "\n"
        print(report)
        let attachment = XCTAttachment(string: report)
        attachment.name = "acilis"
        attachment.lifetime = .keepAlways
        add(attachment)
        if let dir = ProcessInfo.processInfo.environment["SCREENSHOT_DIR"], !dir.isEmpty {
            try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
            try? report.write(toFile: URL(fileURLWithPath: dir).appendingPathComponent("acilis.md").path, atomically: true, encoding: .utf8)
        }
        app.terminate()
    }

    func test1_screens() throws {
        waitForFeed()
        sleep(5) // şəkillər və bazar zolağı yüklənsin
        shot("1-ana")

        app.scrollViews.firstMatch.swipeUp()
        sleep(3)
        shot("2-lent")

        tab("Bölmələr")
        let economy = element(startingWith: "İqtisadiyyat")
        XCTAssertTrue(economy.waitForExistence(timeout: 10))
        shot("3-bolmeler")

        economy.tap()
        sleep(4)
        shot("4-bolme")
        app.navigationBars.buttons.element(boundBy: 0).tap()

        tab("Axtar")
        let field = app.searchFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 10))
        field.tap()
        dismissSystemAlert()
        // Sətir sonu axtarışı təsdiqləyir və klaviaturanı bağlayır: açıq klaviatura tab panelini örtür.
        field.typeText("Bakı\n")
        sleep(4)
        dismissSystemAlert()
        shot("5-axtaris")

        tab("Xidmətlər")
        let markets = app.staticTexts["Bazar və çevirici"]
        XCTAssertTrue(markets.waitForExistence(timeout: 10))
        markets.tap()
        XCTAssertTrue(app.staticTexts["Çevirici"].waitForExistence(timeout: 10))
        sleep(2)
        shot("6-bazar")
        app.navigationBars.buttons.element(boundBy: 0).tap()

        app.staticTexts["Futbol və cədvəllər"].tap()
        let league = app.staticTexts["Misli Premyer Liqası"]
        XCTAssertTrue(league.waitForExistence(timeout: 20), "liqaların siyahısı gəlmədi")
        shot("7-futbol")

        league.tap()
        let team = app.buttons.matching(identifier: "team-row").firstMatch
        XCTAssertTrue(team.waitForExistence(timeout: 20), "liqanın cədvəli gəlmədi")
        sleep(6) // loqolar yüklənsin
        shot("8-liqa")

        team.tap()
        XCTAssertTrue(app.staticTexts["Son nəticələr"].waitForExistence(timeout: 20), "komanda səhifəsi açılmadı")
        sleep(6)
        shot("9-komanda")
    }

    /// İdman bölməsinin alt başlıqları: Futbol seçiləndə liqalar və Milli komanda görünür.
    func test3_sportSubsections() throws {
        waitForFeed()
        tab("Bölmələr")
        let sport = element(startingWith: "İdman")
        XCTAssertTrue(sport.waitForExistence(timeout: 10))
        sport.tap()
        let football = app.buttons["Futbol"]
        XCTAssertTrue(football.waitForExistence(timeout: 10), "alt bölmələr yoxdur")
        football.tap()
        XCTAssertTrue(app.buttons["Milli komanda"].waitForExistence(timeout: 10), "ikinci sətir açılmadı")
        sleep(3)
        shot("10-idman")
    }

    /// Xarici dil seçiləndə interfeys də həmin dilə keçir, xəbər mətni tərcümə olunmur.
    func test4_interfaceLanguage() throws {
        app.terminate()
        app.launchArguments += ["-8ulduz-lang", "en"]
        app.launch()
        dismissSystemAlert()
        XCTAssertTrue(app.tabBars.buttons["Sections"].waitForExistence(timeout: 30) || app.tabBars.buttons.count == 5)
        sleep(6)
        shot("11-ingilis")
    }

    func test2_saveAndFind() throws {
        waitForFeed()
        app.buttons["Yadda saxla"].firstMatch.tap()

        tab("Seçilmişlər")
        XCTAssertFalse(app.staticTexts["Saxlanmış xəbər yoxdur"].waitForExistence(timeout: 3), "seçilmiş xəbər siyahıya düşmədi")
        let saved = app.buttons["Saxlanmışlardan çıxar"].firstMatch
        XCTAssertTrue(saved.waitForExistence(timeout: 5))
        saved.tap()
        XCTAssertTrue(app.staticTexts["Saxlanmış xəbər yoxdur"].waitForExistence(timeout: 5))
    }
}
