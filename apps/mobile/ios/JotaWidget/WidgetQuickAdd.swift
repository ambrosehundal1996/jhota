import ActivityKit
import AppIntents
import Foundation
import WidgetKit

struct PendingQuickAdd: Codable {
  let id: String
  let grams: Int
  let date: String
  let loggedAt: String
  let name: String?
  let calories: Int?
  let surface: String?
  let kind: String?
}

/// App Group pending logs so Lock Screen / widget buttons can quick-add
/// without opening the React Native UI.
enum WidgetQuickAdd {
  static let pendingKey = "pendingQuickAdds"
  static let lastLogAtKey = "quickAddLastLogAt"
  static let lastLogGramsKey = "quickAddLastLogGrams"
  static let lastLogKeyKey = "quickAddLastLogKey"
  static let presets = [20, 30]
  static let debounce: TimeInterval = 0.7
  static let lastPendingIdKey = "quickAddLastPendingId"
  static let undoIdsKey = "pendingUndoIds"
  static let snapshotBeforeAddKey = "snapshotBeforeQuickAdd"

  private static var defaults: UserDefaults? {
    UserDefaults(suiteName: WidgetSnapshot.appGroup)
  }

  /// One-tap gram button. Returns 0 when storage is missing or the tap is a bounce.
  @discardableResult
  static func logGrams(_ grams: Int, surface: String = "home_widget", now: Date = Date()) -> Int {
    logFood(name: nil, grams: grams, calories: nil, surface: surface, kind: "preset_grams", now: now)
  }

  /// Logs a recent food or a plain gram amount. Returns 0 when storage is missing or the tap is a bounce.
  @discardableResult
  static func logFood(
    name: String?,
    grams: Int,
    calories: Int?,
    surface: String = "lock_screen",
    kind: String = "recent_food",
    now: Date = Date()
  ) -> Int {
    let amount = min(500, max(1, grams))
    guard let defaults else { return 0 }
    let foodName = trimmedName(name)
    let calorieValue = sanitizedCalories(calories)
    let logKey = "\(foodName ?? "")|\(amount)"
    let lastAt = defaults.object(forKey: lastLogAtKey) as? TimeInterval
    let lastKey = defaults.string(forKey: lastLogKeyKey)
    if let lastAt, lastKey == logKey, now.timeIntervalSince1970 - lastAt < debounce {
      return 0
    }

    let iso = ISO8601DateFormatter()
    iso.formatOptions = [.withInternetDateTime]
    let pending = PendingQuickAdd(
      id: UUID().uuidString.lowercased(),
      grams: amount,
      date: WidgetSnapshot.localDate(now),
      loggedAt: iso.string(from: now),
      name: foodName,
      calories: calorieValue,
      surface: surface,
      kind: kind
    )
    var queue = loadPending()
    queue.append(pending)
    savePending(queue)
    defaults.set(now.timeIntervalSince1970, forKey: lastLogAtKey)
    defaults.set(amount, forKey: lastLogGramsKey)
    defaults.set(logKey, forKey: lastLogKeyKey)
    defaults.set(pending.id, forKey: lastPendingIdKey)

    if let current = WidgetSnapshot.load()?.resolved(for: now),
       let data = try? JSONEncoder().encode(current),
       let json = String(data: data, encoding: .utf8) {
      defaults.set(json, forKey: snapshotBeforeAddKey)
    }
    if var snapshot = WidgetSnapshot.load()?.resolved(for: now) {
      snapshot = snapshot.applyingQuickAdd(amount, calories: calorieValue, now: now)
      snapshot.save()
      snapshot.pushLiveActivity()
    }
    WidgetCenter.shared.reloadAllTimelines()
    return amount
  }

  private static func trimmedName(_ name: String?) -> String? {
    guard let trimmed = name?.trimmingCharacters(in: .whitespacesAndNewlines), !trimmed.isEmpty else { return nil }
    return String(trimmed.prefix(40))
  }

  private static func sanitizedCalories(_ calories: Int?) -> Int? {
    guard let calories, calories >= 0, calories <= 20_000 else { return nil }
    return calories
  }

  static func takePending() -> [PendingQuickAdd] {
    let pending = loadPending()
    savePending([])
    return pending
  }

  /// Removes the last Lock Screen log if the app has not ingested it yet. Otherwise queues an undo id.
  @discardableResult
  static func undoLast() -> String? {
    guard let defaults, let id = defaults.string(forKey: lastPendingIdKey) else { return nil }
    var queue = loadPending()
    if let index = queue.firstIndex(where: { $0.id == id }) {
      let removed = queue.remove(at: index)
      savePending(queue)
      if let json = defaults.string(forKey: snapshotBeforeAddKey),
         let data = json.data(using: .utf8),
         let snapshot = try? JSONDecoder().decode(WidgetSnapshot.self, from: data) {
        snapshot.save()
        snapshot.pushLiveActivity()
      }
      defaults.removeObject(forKey: lastPendingIdKey)
      WidgetCenter.shared.reloadAllTimelines()
      return id
    }
    var undos = (defaults.array(forKey: undoIdsKey) as? [String]) ?? []
    undos.append(id)
    defaults.set(undos, forKey: undoIdsKey)
    defaults.removeObject(forKey: lastPendingIdKey)
    return id
  }

  static func takeUndos() -> [String] {
    let ids = (defaults?.array(forKey: undoIdsKey) as? [String]) ?? []
    defaults?.set([], forKey: undoIdsKey)
    return ids
  }

  private static func loadPending() -> [PendingQuickAdd] {
    guard let data = defaults?.data(forKey: pendingKey) else { return [] }
    return (try? JSONDecoder().decode([PendingQuickAdd].self, from: data)) ?? []
  }

  private static func savePending(_ pending: [PendingQuickAdd]) {
    let data = (try? JSONEncoder().encode(pending)) ?? Data()
    defaults?.set(data, forKey: pendingKey)
  }
}

struct LogQuickAddIntent: AppIntent {
  static var title: LocalizedStringResource = "Log protein"
  static var description = IntentDescription("Add protein grams from the widget.")
  static var isDiscoverable = false
  static var openAppWhenRun = false

  @Parameter(title: "Grams")
  var grams: Int

  init() { grams = WidgetQuickAdd.presets[0] }
  init(grams: Int) { self.grams = grams }

  func perform() async throws -> some IntentResult {
    WidgetQuickAdd.logGrams(grams, surface: "home_widget")
    return .result()
  }
}

struct LogQuickAddLiveIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "Log protein"
  static var openAppWhenRun = false

  @Parameter(title: "Grams")
  var grams: Int

  init() { grams = WidgetQuickAdd.presets[0] }
  init(grams: Int) { self.grams = grams }

  func perform() async throws -> some IntentResult {
    WidgetQuickAdd.logGrams(grams, surface: "lock_screen")
    return .result()
  }
}

struct LogRecentFoodLiveIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "Log recent food"
  static var openAppWhenRun = false

  @Parameter(title: "Name")
  var name: String

  @Parameter(title: "Grams")
  var grams: Int

  /// Negative means the food has no calorie value.
  @Parameter(title: "Calories")
  var calories: Int

  init() {
    name = ""
    grams = WidgetQuickAdd.presets[0]
    calories = -1
  }

  init(name: String, grams: Int, calories: Int?) {
    self.name = name
    self.grams = grams
    self.calories = calories ?? -1
  }

  func perform() async throws -> some IntentResult {
    WidgetQuickAdd.logFood(
      name: name,
      grams: grams,
      calories: calories >= 0 ? calories : nil,
      surface: "lock_screen",
      kind: "recent_food"
    )
    return .result()
  }
}

struct UndoLastLogLiveIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "Undo last log"
  static var openAppWhenRun = false

  func perform() async throws -> some IntentResult {
    WidgetQuickAdd.undoLast()
    return .result()
  }
}


