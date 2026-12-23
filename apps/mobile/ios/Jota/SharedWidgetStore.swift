import ActivityKit
import Foundation
import WidgetKit

/// Writes the widget snapshot JSON into the shared App Group and refreshes widget timelines.
@objc(SharedWidgetStore)
class SharedWidgetStore: NSObject {
  static let appGroup = "group.app.jota"
  static let snapshotKey = "widgetSnapshot"

  @objc static func requiresMainQueueSetup() -> Bool { false }

  @objc(setSnapshot:resolver:rejecter:)
  func setSnapshot(
    _ json: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    guard let defaults = UserDefaults(suiteName: Self.appGroup) else {
      reject("no_app_group", "App Group \(Self.appGroup) is not configured", nil)
      return
    }
    defaults.set(json, forKey: Self.snapshotKey)
    WidgetCenter.shared.reloadAllTimelines()
    WidgetLiveActivity.push(json: json)
    resolve(nil)
  }

  @objc(takePendingQuickAdds:rejecter:)
  func takePendingQuickAdds(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    let pending = WidgetQuickAdd.takePending()
    resolve(
      pending.map { item in
        var row: [String: Any] = [
          "id": item.id,
          "grams": item.grams,
          "date": item.date,
          "loggedAt": item.loggedAt,
        ]
        if let name = item.name { row["name"] = name }
        if let calories = item.calories { row["calories"] = calories }
        if let surface = item.surface { row["surface"] = surface }
        if let kind = item.kind { row["kind"] = kind }
        return row
      }
    )
  }

  @objc(takePendingUndos:rejecter:)
  func takePendingUndos(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    resolve(WidgetQuickAdd.takeUndos())
  }

  @objc(getWidgetStatus:rejecter:)
  func getWidgetStatus(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    let hasLockScreenActivity = !Activity<ProteinActivityAttributes>.activities.isEmpty
    let liveActivitiesEnabled = ActivityAuthorizationInfo().areActivitiesEnabled
    WidgetCenter.shared.getCurrentConfigurations { result in
      let families: [String]
      switch result {
      case .success(let infos):
        families = Array(Set(infos.map { Self.familyName($0.family) })).sorted()
      case .failure:
        families = []
      }
      resolve([
        "hasLockScreenActivity": hasLockScreenActivity,
        "liveActivitiesEnabled": liveActivitiesEnabled,
        "hasHomeWidget": !families.isEmpty,
        "widgetFamilies": families,
      ])
    }
  }

  private static func familyName(_ family: WidgetFamily) -> String {
    switch family {
    case .systemSmall: return "systemSmall"
    case .systemMedium: return "systemMedium"
    case .systemLarge: return "systemLarge"
    case .systemExtraLarge: return "systemExtraLarge"
    case .accessoryCircular: return "accessoryCircular"
    case .accessoryRectangular: return "accessoryRectangular"
    case .accessoryInline: return "accessoryInline"
    @unknown default: return "unknown"
    }
  }
}
