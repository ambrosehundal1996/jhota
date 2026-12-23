import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

private let forest = Color(red: 0x10 / 255, green: 0x3B / 255, blue: 0x2D / 255)
private let cream = Color(red: 0xF7 / 255, green: 0xF8 / 255, blue: 0xF3 / 255)
private let lime = Color(red: 0xB7 / 255, green: 0xEC / 255, blue: 0x92 / 255)
private let ringTrack = Color(red: 0x24 / 255, green: 0x54 / 255, blue: 0x45 / 255)
private let amber = Color(red: 0xF2 / 255, green: 0xC9 / 255, blue: 0x7D / 255)
private let coral = Color(red: 0xEC / 255, green: 0xA0 / 255, blue: 0x79 / 255)
private let muted = cream.opacity(0.64)
private let track = Color.white.opacity(0.14)

private func familyName(_ family: WidgetFamily) -> String {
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

private func link(_ path: String, src: String = "home_widget", family: WidgetFamily? = nil) -> URL {
  if let family {
    return URL(string: "jota://\(path)?src=\(src)&family=\(familyName(family))")!
  }
  return URL(string: "jota://\(path)?src=\(src)")!
}

private func goalRangeCopy(_ snapshot: WidgetSnapshot) -> String {
  "Goal \(snapshot.goalMin)–\(snapshot.goalMax)g"
}

// MARK: - Timeline

struct JotaEntry: TimelineEntry {
  let date: Date
  let snapshot: WidgetSnapshot
  let isPlaceholder: Bool
}  

struct JotaProvider: TimelineProvider {
  func placeholder(in context: Context) -> JotaEntry {
    JotaEntry(date: Date(), snapshot: .placeholder, isPlaceholder: true)
  }

  func getSnapshot(in context: Context, completion: @escaping (JotaEntry) -> Void) {
    let now = Date()
    completion(
      JotaEntry(
        date: now,
        snapshot: WidgetSnapshot.load()?.resolved(for: now) ?? .placeholder,
        isPlaceholder: WidgetSnapshot.load() == nil
      )
    )
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<JotaEntry>) -> Void) {
    let now = Date()
    let stored = WidgetSnapshot.load()
    let current = JotaEntry(
      date: now,
      snapshot: stored?.resolved(for: now) ?? .placeholder,
      isPlaceholder: stored == nil
    )
    let midnight = WidgetSnapshot.startOfNextDay(after: now)
    var entries = [current]
    if let stored {
      entries.append(
        JotaEntry(date: midnight, snapshot: stored.resolved(for: midnight), isPlaceholder: false)
      )
    }
    completion(Timeline(entries: entries, policy: .after(midnight.addingTimeInterval(60))))
  }
}

// MARK: - Pieces

struct ProgressHeader: View {
  let state: WidgetProgressState
  let total: Int
  let goalMin: Int
  let goalMax: Int
  var numberSize: CGFloat = 28
  var accessory: Bool = false
  var showCalories: Bool = false
  var calories: Int? = nil

  var body: some View {
    VStack(alignment: .leading, spacing: 3) {
      Text(state.headline)
        .font(.system(size: headlineSize, weight: .bold, design: .rounded))
        .foregroundStyle(headlineColor)
        .minimumScaleFactor(0.55)
        .lineLimit(1)
      Text(state.supporting(total: total, goalMin: goalMin, goalMax: goalMax, showCalories: showCalories, calories: calories))
        .font(.system(size: accessory ? 11 : 13, weight: .medium))
        .foregroundStyle(accessory ? Color.primary.opacity(0.78) : muted)
        .lineLimit(1)
        .minimumScaleFactor(0.75)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(state.accessibilityLabel(total: total, goalMin: goalMin, goalMax: goalMax, showCalories: showCalories, calories: calories))
  }

  private var headlineSize: CGFloat {
    switch state {
    case .getStarted: return min(18, numberSize * 0.68)
    case .almostThere: return min(22, numberSize * 0.82)
    default: return numberSize
    }
  }

  private var headlineColor: Color {
    if accessory { return .primary }
    return state.celebrates ? lime : cream
  }
}

struct RangeBar: View {
  let snapshot: WidgetSnapshot
  var height: CGFloat = 8

  var body: some View {
    let layout = snapshot.rangeLayout
    GeometryReader { geo in
      let w = geo.size.width
      ZStack(alignment: .leading) {
        ZStack(alignment: .leading) {
          Capsule().fill(track)
          Capsule()
            .fill(lime.opacity(0.28))
            .frame(width: max(4, (layout.maxEnd - layout.minStart) * w))
            .offset(x: layout.minStart * w)
          if snapshot.total > 0 {
            Capsule()
              .fill(lime)
              .frame(width: max(6, min(w, layout.current * w)))
          }
        }
        .clipShape(Capsule())
        tick(at: layout.minStart * w, height: height)
        tick(at: layout.maxEnd * w, height: height)
      }
    }
    .frame(height: height)
    .accessibilityHidden(true)
  }

  private func tick(at x: CGFloat, height: CGFloat) -> some View {
    Capsule()
      .fill(lime)
      .frame(width: 2, height: height + 4)
      .offset(x: max(0, x - 1))
  }
}

struct SnapButton: View {
  var size: CGFloat = 40
  var src: String = "home_widget"
  var family: WidgetFamily? = nil

  var body: some View {
    Link(destination: link("log/photo", src: src, family: family)) {
      Image(systemName: "camera.fill")
        .font(.system(size: size * 0.38, weight: .semibold))
        .foregroundStyle(forest)
        .frame(width: size, height: size)
        .background(Circle().fill(lime))
    }
    .buttonStyle(.plain)
    .accessibilityLabel("Snap meal")
  }
}

struct QuickLogRow: View {
  var compact: Bool = false
  var liveActivity: Bool = false
  var src: String = "home_widget"
  var family: WidgetFamily? = nil
  var buttonHeight: CGFloat? = nil
  var buttonFont: CGFloat? = nil
  var buttonSpacing: CGFloat? = nil

  private var height: CGFloat { buttonHeight ?? (compact ? 32 : 40) }
  private var labelSize: CGFloat { buttonFont ?? (compact ? 12 : 13) }
  private var spacing: CGFloat { buttonSpacing ?? (compact ? 6 : 8) }

  var body: some View {
    HStack(spacing: spacing) {
      if liveActivity {
        Button(intent: LogQuickAddLiveIntent(grams: 20)) { addLabel(20) }
          .buttonStyle(.plain)
          .accessibilityLabel("Add 20 grams of protein")
        Button(intent: LogQuickAddLiveIntent(grams: 30)) { addLabel(30) }
          .buttonStyle(.plain)
          .accessibilityLabel("Add 30 grams of protein")
      } else {
        Button(intent: LogQuickAddIntent(grams: 20)) { addLabel(20) }
          .buttonStyle(.plain)
          .accessibilityLabel("Add 20 grams of protein")
        Button(intent: LogQuickAddIntent(grams: 30)) { addLabel(30) }
          .buttonStyle(.plain)
          .accessibilityLabel("Add 30 grams of protein")
      }
      Link(destination: link("log/quick-add", src: src, family: family)) {
        customLabel
      }
      .buttonStyle(.plain)
      .accessibilityLabel("Custom protein amount")
    }
  }

  private func addLabel(_ grams: Int) -> some View {
    Text("+\(grams)g")
      .font(.system(size: labelSize, weight: .heavy, design: .rounded))
      .foregroundStyle(forest)
      .lineLimit(1)
      .minimumScaleFactor(0.8)
      .frame(maxWidth: .infinity, minHeight: height)
      .background(Capsule().fill(lime))
  }

  private var customLabel: some View {
    Text("Custom +")
      .font(.system(size: labelSize, weight: .semibold, design: .rounded))
      .foregroundStyle(cream)
      .lineLimit(1)
      .minimumScaleFactor(0.8)
      .frame(maxWidth: .infinity, minHeight: height)
      .background(
        Capsule()
          .fill(Color.white.opacity(0.08))
          .overlay(Capsule().stroke(cream.opacity(0.28), lineWidth: 1))
      )
  }
}

struct WeekDots: View {
  let snapshot: WidgetSnapshot

  var body: some View {
    HStack(spacing: 8) {
      ForEach(Array(snapshot.week.enumerated()), id: \.offset) { _, day in
        Circle()
          .fill(day.reached ? lime : (day.total > 0 ? cream.opacity(0.4) : track))
          .frame(width: 8, height: 8)
          .accessibilityLabel(day.reached ? "Goal reached" : "\(day.total) grams")
      }
    }
  }
}

private extension View {
  func jotaOpaqueBackground() -> some View {
    containerBackground(for: .widget) { forest }
  }
}

// MARK: - Families

struct JotaWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let entry: JotaEntry

  var body: some View {
    let s = entry.snapshot
    let state = s.progressState
    switch family {
    case .systemMedium:
      VStack(alignment: .leading, spacing: 10) {
        HStack(alignment: .top, spacing: 12) {
          ProgressHeader(
            state: state,
            total: s.total,
            goalMin: s.goalMin,
            goalMax: s.goalMax,
            numberSize: 30,
            showCalories: s.showCalories == true,
            calories: s.calories
          )
          Spacer(minLength: 8)
          SnapButton(size: 40, src: "home_widget", family: family)
        }
        RangeBar(snapshot: s)
        QuickLogRow(src: "home_widget", family: family)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
      .padding(16)
      .widgetURL(link("today", src: "home_widget", family: family))

    case .systemLarge:
      VStack(alignment: .leading, spacing: 16) {
        HStack(alignment: .top, spacing: 12) {
          ProgressHeader(
            state: state,
            total: s.total,
            goalMin: s.goalMin,
            goalMax: s.goalMax,
            numberSize: 36,
            showCalories: s.showCalories == true,
            calories: s.calories
          )
          Spacer(minLength: 8)
          SnapButton(size: 44, src: "home_widget", family: family)
        }
        RangeBar(snapshot: s, height: 10)
        HStack {
          Text(goalRangeCopy(s))
            .font(.caption)
            .foregroundStyle(muted)
          Spacer()
          WeekDots(snapshot: s)
        }
        QuickLogRow(src: "home_widget", family: family)
        Spacer(minLength: 0)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
      .padding(16)
      .widgetURL(link("today", src: "home_widget", family: family))

    default:
      VStack(alignment: .leading, spacing: 8) {
        HStack(alignment: .top) {
          ProgressHeader(
            state: state,
            total: s.total,
            goalMin: s.goalMin,
            goalMax: s.goalMax,
            numberSize: 22,
            showCalories: s.showCalories == true,
            calories: s.calories
          )
          Spacer(minLength: 4)
          SnapButton(size: 34, src: "home_widget", family: family)
        }
        RangeBar(snapshot: s, height: 6)
        Spacer(minLength: 0)
        QuickLogRow(compact: true, src: "home_widget", family: family)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
      .padding(14)
      .widgetURL(link("today", src: "home_widget", family: family))
    }
  }
}

struct JotaWidget: Widget {
  let kind = "JotaWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: JotaProvider()) { entry in
      JotaWidgetView(entry: entry)
        .jotaOpaqueBackground()
        .redacted(reason: entry.isPlaceholder ? .placeholder : [])
    }
    .configurationDisplayName("Protein to go")
    .description("See remaining protein, add 20g or 30g, or snap a meal.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    .contentMarginsDisabled()
    .containerBackgroundRemovable(false)
  }
}

// MARK: - Lock screen rings (Option B — Twin Side-by-Side Rings)

/// Widths and heights the lock screen can be offered. ViewThatFits picks the first preset
/// that fits both horizontally and vertically, keeping total height strictly under iOS's 160pt Live Activity cap.
private struct LockMetrics {
  let idealWidth: CGFloat
  let maxContentWidth: CGFloat
  let soloRing: CGFloat
  let twinRing: CGFloat
  let soloLineWidth: CGFloat
  let twinLineWidth: CGFloat
  let soloValueFont: CGFloat
  let twinValueFont: CGFloat
  let ringEyebrowFont: CGFloat
  let sublabelFont: CGFloat
  let sublabelGap: CGFloat
  let sublabelHeight: CGFloat
  let ringColumnWidth: CGFloat
  let ringGap: CGFloat
  let camera: CGFloat
  let buttonHeight: CGFloat
  let buttonFont: CGFloat
  let itemSpacing: CGFloat
  let sectionSpacing: CGFloat
  let horizontalPadding: CGFloat
  let verticalPadding: CGFloat

  /// iPhone Duo / wide lock screen (~420pt+ width, total height 151pt solo / 149pt twin <= 152pt)
  static let wide = LockMetrics(
    idealWidth: 420, maxContentWidth: 560,
    soloRing: 76, twinRing: 74,
    soloLineWidth: 8.5, twinLineWidth: 8,
    soloValueFont: 21, twinValueFont: 18,
    ringEyebrowFont: 8, sublabelFont: 11.5, sublabelGap: 2, sublabelHeight: 14,
    ringColumnWidth: 114, ringGap: 32,
    camera: 34,
    buttonHeight: 36, buttonFont: 14, itemSpacing: 12, sectionSpacing: 7,
    horizontalPadding: 18, verticalPadding: 8
  )

  /// iPhone 16 Pro / Pro Max / 18 Pro (~386pt width, total height 148pt solo / 146pt twin <= 150pt)
  static let roomy = LockMetrics(
    idealWidth: 360, maxContentWidth: 480,
    soloRing: 74, twinRing: 72,
    soloLineWidth: 8, twinLineWidth: 7.5,
    soloValueFont: 20, twinValueFont: 17,
    ringEyebrowFont: 8, sublabelFont: 11, sublabelGap: 2, sublabelHeight: 13,
    ringColumnWidth: 104, ringGap: 24,
    camera: 32,
    buttonHeight: 34, buttonFont: 13, itemSpacing: 8, sectionSpacing: 7,
    horizontalPadding: 14, verticalPadding: 9
  )

  /// iPhone 16 / 15 / mini (~344pt width, total height 142pt solo / 138pt twin <= 144pt)
  static let regular = LockMetrics(
    idealWidth: 312, maxContentWidth: 420,
    soloRing: 72, twinRing: 68,
    soloLineWidth: 7.5, twinLineWidth: 7,
    soloValueFont: 19, twinValueFont: 16,
    ringEyebrowFont: 7.5, sublabelFont: 10.5, sublabelGap: 3, sublabelHeight: 13,
    ringColumnWidth: 94, ringGap: 18,
    camera: 30,
    buttonHeight: 32, buttonFont: 12, itemSpacing: 7, sectionSpacing: 6,
    horizontalPadding: 12, verticalPadding: 8
  )

  /// iPhone SE / compact (~292pt width, total height 131pt solo / 129pt twin <= 136pt)
  static let compact = LockMetrics(
    idealWidth: 250, maxContentWidth: 360,
    soloRing: 64, twinRing: 62,
    soloLineWidth: 6.5, twinLineWidth: 6,
    soloValueFont: 17, twinValueFont: 14.5,
    ringEyebrowFont: 7, sublabelFont: 9.5, sublabelGap: 3, sublabelHeight: 12,
    ringColumnWidth: 82, ringGap: 12,
    camera: 28,
    buttonHeight: 30, buttonFont: 11, itemSpacing: 6, sectionSpacing: 6,
    horizontalPadding: 10, verticalPadding: 8
  )
}

private struct MetricRing: View {
  let progress: Double
  let strokeColor: Color
  let valueText: String
  let eyebrowText: String
  let eyebrowColor: Color
  let sublabelText: String
  let sublabelColor: Color
  let diameter: CGFloat
  let lineWidth: CGFloat
  let valueFont: CGFloat
  let eyebrowFont: CGFloat
  let sublabelFont: CGFloat
  let sublabelGap: CGFloat
  let sublabelHeight: CGFloat
  let columnWidth: CGFloat
  let accessibilityText: String

  private var clampedProgress: Double {
    min(1, max(0, progress))
  }

  var body: some View {
    VStack(spacing: sublabelGap) {
      ZStack {
        Circle()
          .stroke(ringTrack, lineWidth: lineWidth)
          .padding(lineWidth / 2)
        if clampedProgress > 0 {
          Circle()
            .trim(from: 0, to: clampedProgress)
            .stroke(
              strokeColor,
              style: StrokeStyle(lineWidth: lineWidth, lineCap: .round)
            )
            .rotationEffect(.degrees(-90))
            .padding(lineWidth / 2)
        }
        VStack(spacing: 1) {
          Text(valueText)
            .contentTransition(.numericText(countsDown: false))
            .font(.system(size: valueFont, weight: .bold, design: .rounded))
            .monospacedDigit()
            .foregroundStyle(cream)
            .lineLimit(1)
            .minimumScaleFactor(0.55)
          Text(eyebrowText)
            .font(.system(size: eyebrowFont, weight: .heavy, design: .rounded))
            .tracking(0.4)
            .foregroundStyle(eyebrowColor)
            .lineLimit(1)
            .minimumScaleFactor(0.75)
        }
        .frame(width: max(20, diameter - lineWidth * 2 - 6))
      }
      .frame(width: diameter, height: diameter)

      Text(sublabelText)
        .font(.system(size: sublabelFont, weight: .semibold, design: .rounded))
        .monospacedDigit()
        .foregroundStyle(sublabelColor)
        .lineLimit(1)
        .minimumScaleFactor(0.7)
        .frame(height: sublabelHeight)
    }
    .frame(width: columnWidth)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(accessibilityText)
  }
}

private struct LockQuickLogRow: View {
  /// Protein + calories: up to 3 recent foods (falling back to +20g / +30g / Custom + if empty).
  /// Protein only: +20g, +30g, and Custom +.
  let showsCalories: Bool
  let recents: [WidgetRecentFood]
  let metrics: LockMetrics

  private var foods: [WidgetRecentFood] {
    Array(recents.prefix(3)).filter { !$0.name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && $0.grams > 0 }
  }

  var body: some View {
    HStack(spacing: metrics.itemSpacing) {
      if !foods.isEmpty {
        ForEach(Array(foods.enumerated()), id: \.offset) { _, food in
          Button(intent: LogRecentFoodLiveIntent(name: food.name, grams: food.grams, calories: food.calories)) {
            foodLabel(food)
          }
          .buttonStyle(.plain)
          .accessibilityLabel("Log \(food.name), \(food.grams) grams")
        }
      } else {
        gramButton(20)
        gramButton(30)
        Link(destination: link("log/quick-add", src: "lock_screen")) {
          Text("Custom +")
            .font(.system(size: metrics.buttonFont, weight: .semibold, design: .rounded))
            .foregroundStyle(cream)
            .lineLimit(1)
            .minimumScaleFactor(0.8)
            .frame(maxWidth: .infinity)
            .frame(height: metrics.buttonHeight)
            .background(
              Capsule()
                .fill(Color.white.opacity(0.08))
                .overlay(Capsule().stroke(cream.opacity(0.28), lineWidth: 1))
            )
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Custom protein amount")
      }
    }
  }

  private func gramButton(_ grams: Int) -> some View {
    Button(intent: LogQuickAddLiveIntent(grams: grams)) {
      Text("+\(grams)g")
        .font(.system(size: metrics.buttonFont, weight: .heavy, design: .rounded))
        .foregroundStyle(forest)
        .lineLimit(1)
        .minimumScaleFactor(0.8)
        .frame(maxWidth: .infinity)
        .frame(height: metrics.buttonHeight)
        .background(Capsule().fill(lime))
    }
    .buttonStyle(.plain)
    .accessibilityLabel("Add \(grams) grams of protein")
  }

  private func foodLabel(_ food: WidgetRecentFood) -> some View {
    VStack(spacing: 0) {
      Text(food.name)
        .font(.system(size: max(10, metrics.buttonFont - 1), weight: .heavy, design: .rounded))
        .lineLimit(1)
        .minimumScaleFactor(0.7)
      Text(food.calories != nil && showsCalories ? "\(food.grams)g · \(food.calories!) kcal" : "\(food.grams)g")
        .font(.system(size: max(9, metrics.buttonFont - 2), weight: .semibold, design: .rounded))
        .lineLimit(1)
    }
    .foregroundStyle(forest)
    .padding(.horizontal, 6)
    .frame(maxWidth: .infinity)
    .frame(height: metrics.buttonHeight)
    .background(Capsule().fill(lime))
  }
}

private struct LockScreenBanner: View {
  let state: ProteinActivityAttributes.ContentState
  let metrics: LockMetrics

  private var showsCalories: Bool {
    state.showCalories == true || (state.calorieGoal ?? 0) > 0
  }

  private func proteinRing(solo: Bool) -> some View {
    let safeTotal = max(0, state.total)
    let goalHit = state.goalMin > 0 && safeTotal >= state.goalMin
    let progress: Double = state.goalMin > 0
      ? min(1, Double(safeTotal) / Double(state.goalMin))
      : (safeTotal > 0 ? 1 : 0)
    let sublabel = state.total > state.goalMax ? "Above range" : goalHit ? "In range" : "\(state.toGoal)g to range"
    let accessibility = goalHit
      ? "\(safeTotal) grams of protein eaten. Daily goal of \(state.goalMin) to \(state.goalMax) grams hit."
      : "\(safeTotal) grams of protein eaten. Goal \(state.goalMin) to \(state.goalMax) grams."

    return MetricRing(
      progress: progress,
      strokeColor: lime,
      valueText: "\(safeTotal)g",
      eyebrowText: "PROTEIN",
      eyebrowColor: lime,
      sublabelText: sublabel,
      sublabelColor: goalHit ? lime : muted,
      diameter: solo ? metrics.soloRing : metrics.twinRing,
      lineWidth: solo ? metrics.soloLineWidth : metrics.twinLineWidth,
      valueFont: solo ? metrics.soloValueFont : metrics.twinValueFont,
      eyebrowFont: metrics.ringEyebrowFont,
      sublabelFont: metrics.sublabelFont,
      sublabelGap: metrics.sublabelGap,
      sublabelHeight: metrics.sublabelHeight,
      columnWidth: solo ? max(metrics.ringColumnWidth, metrics.soloRing + 36) : metrics.ringColumnWidth,
      accessibilityText: accessibility
    )
  }

  private var calorieRing: some View {
    let safeEaten = max(0, state.calories ?? 0)
    let target = (state.calorieGoal ?? 0) > 0 ? state.calorieGoal : nil

    let progress: Double
    let isOver: Bool
    let valueText: String
    let eyebrowText: String
    let sublabelText: String
    let accessibility: String

    if let target {
      isOver = safeEaten > target
      let over = max(0, safeEaten - target)
      let remaining = max(0, target - safeEaten)
      progress = min(1, Double(safeEaten) / Double(target))
      valueText = isOver ? "+\(grouped(over))" : grouped(remaining)
      eyebrowText = isOver ? "KCAL OVER" : "KCAL LEFT"
      sublabelText = state.caloriesComplete == false ? "Incomplete" : "\(grouped(safeEaten)) of \(grouped(target)) kcal"
      accessibility = isOver
        ? "\(over) calories over goal. \(safeEaten) of \(target) calories eaten."
        : "\(remaining) calories remaining. \(safeEaten) of \(target) calories eaten."
    } else {
      isOver = false
      progress = safeEaten > 0 ? 1 : 0
      valueText = grouped(safeEaten)
      eyebrowText = "CALORIES"
      sublabelText = "eaten today"
      accessibility = "\(safeEaten) calories eaten today."
    }

    let accent = isOver ? coral : amber

    return MetricRing(
      progress: progress,
      strokeColor: accent,
      valueText: valueText,
      eyebrowText: eyebrowText,
      eyebrowColor: accent,
      sublabelText: sublabelText,
      sublabelColor: isOver ? coral : muted,
      diameter: metrics.twinRing,
      lineWidth: metrics.twinLineWidth,
      valueFont: metrics.twinValueFont,
      eyebrowFont: metrics.ringEyebrowFont,
      sublabelFont: metrics.sublabelFont,
      sublabelGap: metrics.sublabelGap,
      sublabelHeight: metrics.sublabelHeight,
      columnWidth: metrics.ringColumnWidth,
      accessibilityText: accessibility
    )
  }

  private var camera: some View {
    let quickAdd = state.cameraAction == "quick_add"
    return Link(destination: link(quickAdd ? "log/quick-add" : "log/photo", src: "lock_screen")) {
      Image(systemName: quickAdd ? "bolt.fill" : "camera.fill")
        .font(.system(size: metrics.camera * 0.38, weight: .semibold))
        .foregroundStyle(forest)
        .frame(width: metrics.camera, height: metrics.camera)
        .background(Circle().fill(lime))
    }
    .accessibilityLabel(quickAdd ? "Quick add" : "Snap meal")
  }

  var body: some View {
    VStack(alignment: .leading, spacing: metrics.sectionSpacing) {
      ZStack(alignment: .bottomTrailing) {
        Group {
          if showsCalories {
            HStack(alignment: .center, spacing: metrics.ringGap) {
              proteinRing(solo: false)
              calorieRing
            }
            .frame(maxWidth: .infinity)
          } else {
            proteinRing(solo: true)
              .frame(maxWidth: .infinity)
          }
        }
        camera
      }
      if let confirmation = state.confirmation, !confirmation.isEmpty {
        HStack {
          Text("✓ \(confirmation)")
            .font(.system(size: 12, weight: .semibold, design: .rounded))
            .foregroundStyle(lime)
          Spacer()
          Button(intent: UndoLastLogLiveIntent()) {
            Text("Undo")
              .font(.system(size: 12, weight: .semibold, design: .rounded))
              .foregroundStyle(cream)
          }
          .buttonStyle(.plain)
        }
      }
      LockQuickLogRow(
        showsCalories: showsCalories,
        recents: state.recents ?? [],
        metrics: metrics
      )
    }
    .padding(.horizontal, metrics.horizontalPadding)
    .padding(.vertical, metrics.verticalPadding)
    .frame(maxWidth: metrics.maxContentWidth)
    .frame(maxWidth: .infinity, alignment: .center)
    .frame(idealWidth: metrics.idealWidth, alignment: .leading)
    .dynamicTypeSize(...DynamicTypeSize.large)
  }
}

private func grouped(_ value: Int) -> String {
  value.formatted(.number)
}

// MARK: - Lock screen Live Activity

struct ProteinLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: ProteinActivityAttributes.self) { context in
      ViewThatFits(in: [.horizontal, .vertical]) {
        LockScreenBanner(state: context.state, metrics: .wide)
        LockScreenBanner(state: context.state, metrics: .roomy)
        LockScreenBanner(state: context.state, metrics: .regular)
        LockScreenBanner(state: context.state, metrics: .compact)
      }
      .activityBackgroundTint(forest)
      .activitySystemActionForegroundColor(cream)
      .widgetURL(link("today", src: "lock_screen"))
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Text(islandLeading(context.state.progressState, total: context.state.total, left: context.state.toGoal))
            .font(.title2.bold())
        }
        DynamicIslandExpandedRegion(.trailing) {
          Image(systemName: "camera.fill")
            .foregroundStyle(lime)
        }
        DynamicIslandExpandedRegion(.bottom) {
          Text(context.state.progressState.supporting(total: context.state.total, goalMin: context.state.goalMin, goalMax: context.state.goalMax))
            .font(.caption)
            .foregroundStyle(.secondary)
            .lineLimit(1)
            .minimumScaleFactor(0.8)
        }
      } compactLeading: {
        Image(systemName: "camera.fill")
      } compactTrailing: {
        Text(islandCompact(context.state.progressState, left: context.state.toGoal, total: context.state.total))
          .font(.caption.weight(.bold))
      } minimal: {
        Text(context.state.reached ? "✓" : "\(context.state.toGoal)")
          .font(.caption2.weight(.bold))
      }
      .widgetURL(link("log/photo", src: "dynamic_island"))
    }
  }

  private func islandLeading(_ state: WidgetProgressState, total: Int, left: Int) -> String {
    switch state {
    case .getStarted: return "Start"
    case .remaining, .almostThere: return "\(left)g"
    case .goalHit: return "Hit"
    case .aboveMax: return "\(total)g"
    }
  }

  private func islandCompact(_ state: WidgetProgressState, left: Int, total: Int) -> String {
    switch state {
    case .getStarted: return "0g"
    case .remaining, .almostThere: return "\(left)g"
    case .goalHit: return "✓"
    case .aboveMax: return "\(total)g"
    }
  }
}

// MARK: - Lock Screen / Control Center camera (iOS 18+)

@available(iOS 18.0, *)
struct SnapMealIntent: AppIntent {
  static var title: LocalizedStringResource = "Snap meal"
  static var description = IntentDescription("Photograph a meal to log protein.")
  static var openAppWhenRun = true

  func perform() async throws -> some IntentResult & OpensIntent {
    .result(opensIntent: OpenURLIntent(link("log/photo", src: "lock_screen_control")))
  }
}

@available(iOS 18.0, *)
struct SnapMealControl: ControlWidget {
  static let kind = "app.jota.control.snapMeal"

  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: Self.kind) {
      ControlWidgetButton(action: SnapMealIntent()) {
        Label("Snap meal", systemImage: "camera.fill")
      }
    }
    .displayName("Snap meal")
    .description("Open the camera to photograph a meal.")
  }
}

@main
struct JotaWidgetBundle: WidgetBundle {
  var body: some Widget {
    JotaWidget()
    ProteinLiveActivity()
    if #available(iOS 18.0, *) {
      SnapMealControl()
    }
  }
}
