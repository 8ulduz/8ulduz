import Darwin
import Foundation
import Observation

/// Açılış mərhələlərinin vaxtı prosesin başlanğıcından (saniyə). Yalnız UI testi `-8ulduz-olcu` ilə açanda işləyir
/// (`test0_openSpeed`): XCUITest-in öz gözləmələri ölçüyə düşməsin. Adi istifadədə heç nə etmir və heç nə göstərmir.
@MainActor
@Observable
final class LaunchMetrics {
    static let shared = LaunchMetrics()
    nonisolated static let enabled = ProcessInfo.processInfo.arguments.contains("-8ulduz-olcu")

    private(set) var report = "olcu"
    @ObservationIgnored private var marks: [(name: String, at: Double)] = []
    @ObservationIgnored private let start = LaunchMetrics.processStart() ?? Date()

    /// init: AppModel quruldu; task: ilk çəkilişdən sonra dövrə başladı; kes: keş oxundu; ilk: ekranda ilk xəbər; teze: şəbəkədən təzə lent ekranda; xeber / menbe: keçiddən gələn xəbər açıldı.
    func mark(_ name: String) {
        guard Self.enabled, !marks.contains(where: { $0.name == name }) else { return }
        marks.append((name, Date().timeIntervalSince(start)))
        report = marks.map { "\($0.name)=\(String(format: "%.3f", $0.at))" }.joined(separator: ";")
    }

    private static func processStart() -> Date? {
        var info = kinfo_proc()
        var size = MemoryLayout<kinfo_proc>.stride
        var mib: [Int32] = [CTL_KERN, KERN_PROC, KERN_PROC_PID, getpid()]
        guard sysctl(&mib, u_int(mib.count), &info, &size, nil, 0) == 0 else { return nil }
        let t = info.kp_proc.p_starttime
        return Date(timeIntervalSince1970: TimeInterval(t.tv_sec) + TimeInterval(t.tv_usec) / 1_000_000)
    }
}
