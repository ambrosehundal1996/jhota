import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

private let forest = Color(red: 0x10 / 255, green: 0x3B / 255, blue: 0x2D / 255)
private let cream = Color(red: 0xF7 / 255, green: 0xF8 / 255, blue: 0xF3 / 255)
private let lime = Color(red: 0xB7 / 255, green: 0xEC / 255, blue: 0x92 / 255)
private let muted = cream.opacity(0.64)
private let track = Color.white.opacity(0.14)

private func link(_ path: String) -> URL {
  URL(string: "jota://\(path)?src=widget")!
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

  var body: some View {
    Link(destination: link("log/photo")) {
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
      Link(destination: link("log/quick-add")) {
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
          SnapButton(size: 40)
        }
        RangeBar(snapshot: s)
        QuickLogRow()
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
      .padding(16)
      .widgetURL(link("today"))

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
          SnapButton(size: 44)
        }
        RangeBar(snapshot: s, height: 10)
        HStack {
          Text(goalRangeCopy(s))
            .font(.caption)
            .foregroundStyle(muted)
          Spacer()
          WeekDots(snapshot: s)
        }
        QuickLogRow()
        Spacer(minLength: 0)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
      .padding(16)
      .widgetURL(link("today"))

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
          SnapButton(size: 34)
        }
        RangeBar(snapshot: s, height: 6)
        Spacer(minLength: 0)
        QuickLogRow(compact: true)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
      .padding(14)
      .widgetURL(link("today"))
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

// MARK: - Lock screen dial

/// Widths the lock screen can be offered. ViewThatFits picks the first preset
/// whose idealWidth fits, so a narrow phone, a Pro, and a wide Duo each stay inside the card.
private struct LockMetrics {
  let idealWidth: CGFloat
  let maxContentWidth: CGFloat
  let gaugeWidth: CGFloat
  let gaugeHeight: CGFloat
  let lineWidth: CGFloat
  let headline: CGFloat
  /// 0 uses a text calorie total instead of digit wheels.
  let wheel: CGFloat
  let calorieWidth: CGFloat
  let camera: CGFloat
  let buttonHeight: CGFloat
  let buttonFont: CGFloat
  let itemSpacing: CGFloat
  let sectionSpacing: CGFloat
  let horizontalPadding: CGFloat
  let verticalPadding: CGFloat

  static let wide = LockMetrics(
    idealWidth: 480, maxContentWidth: 560,
    gaugeWidth: 176, gaugeHeight: 122, lineWidth: 12, headline: 26,
    wheel: 22, calorieWidth: 120, camera: 36,
    buttonHeight: 42, buttonFont: 15, itemSpacing: 14, sectionSpacing: 12,
    horizontalPadding: 18, verticalPadding: 14
  )
  static let roomy = LockMetrics(
    idealWidth: 360, maxContentWidth: 480,
    gaugeWidth: 156, gaugeHeight: 108, lineWidth: 11, headline: 24,
    wheel: 18, calorieWidth: 104, camera: 34,
    buttonHeight: 38, buttonFont: 14, itemSpacing: 8, sectionSpacing: 10,
    horizontalPadding: 14, verticalPadding: 12
  )
  static let regular = LockMetrics(
    idealWidth: 304, maxContentWidth: 420,
    gaugeWidth: 128, gaugeHeight: 90, lineWidth: 10, headline: 20,
    wheel: 15, calorieWidth: 88, camera: 30,
    buttonHeight: 34, buttonFont: 13, itemSpacing: 6, sectionSpacing: 8,
    horizontalPadding: 12, verticalPadding: 10
  )
  static let compact = LockMetrics(
    idealWidth: 250, maxContentWidth: 360,
    gaugeWidth: 108, gaugeHeight: 78, lineWidth: 8, headline: 18,
    wheel: 0, calorieWidth: 74, camera: 28,
    buttonHeight: 32, buttonFont: 12, itemSpacing: 6, sectionSpacing: 8,
    horizontalPadding: 10, verticalPadding: 10
  )
}

/// Fixed 0–200g semicircle. 0 is the left end, 200 is the right end, and the needle travels over the top.
private let dialMax = 200
private let dialMarks = [0, 50, 100, 150, 200]

private func dialFraction(_ grams: Int) -> Double {
  min(1, max(0, Double(grams) / Double(dialMax)))
}

/// Leaves room for the scale numbers outside the stroke. SwiftUI's clockwise flag is visually flipped, so `false` travels over the top.
private func gaugeGeometry(in size: CGSize, lineWidth: CGFloat) -> (center: CGPoint, radius: CGFloat, labelGap: CGFloat) {
  let labelGap = max(16, lineWidth + 8)
  let bottomPad = max(2, lineWidth * 0.35)
  let stroke = lineWidth / 2
  let radius = max(
    8,
    min(
      size.width / 2 - labelGap - stroke,
      size.height - bottomPad - stroke - labelGap
    )
  )
  let center = CGPoint(x: size.width / 2, y: size.height - bottomPad - stroke)
  return (center, radius, labelGap)
}

private func gaugeAngle(_ t: Double) -> Double {
  (180 + 180 * t) * Double.pi / 180
}

private func gaugePoint(t: Double, in size: CGSize, lineWidth: CGFloat, radiusOffset: CGFloat = 0) -> CGPoint {
  let geo = gaugeGeometry(in: size, lineWidth: lineWidth)
  let angle = gaugeAngle(t)
  let radius = geo.radius + radiusOffset
  return CGPoint(
    x: geo.center.x + radius * CGFloat(cos(angle)),
    y: geo.center.y + radius * CGFloat(sin(angle))
  )
}

private struct GaugeArc: Shape {
  var from: Double
  var to: Double
  var lineWidth: CGFloat

  func path(in rect: CGRect) -> Path {
    let geo = gaugeGeometry(in: rect.size, lineWidth: lineWidth)
    var path = Path()
    path.addArc(
      center: geo.center,
      radius: geo.radius,
      startAngle: .degrees(180 + 180 * from),
      endAngle: .degrees(180 + 180 * to),
      clockwise: false
    )
    return path
  }
}

/// Wedge from partway along the radius out to the current grams.
private struct GaugeNeedle: Shape {
  var t: Double
  var lineWidth: CGFloat

  var animatableData: Double {
    get { t }
    set { t = newValue }
  }

  func path(in rect: CGRect) -> Path {
    let geo = gaugeGeometry(in: rect.size, lineWidth: lineWidth)
    let angle = gaugeAngle(t)
    let cosA = CGFloat(cos(angle))
    let sinA = CGFloat(sin(angle))
    let tip = CGPoint(
      x: geo.center.x + geo.radius * cosA,
      y: geo.center.y + geo.radius * sinA
    )
    let tail = CGPoint(
      x: geo.center.x + geo.radius * 0.46 * cosA,
      y: geo.center.y + geo.radius * 0.46 * sinA
    )
    let span = max(hypot(tip.x - geo.center.x, tip.y - geo.center.y), 1)
    let nx = -(tip.y - geo.center.y) / span
    let ny = (tip.x - geo.center.x) / span
    let half = max(2.5, lineWidth * 0.34)
    var path = Path()
    path.move(to: tip)
    path.addLine(to: CGPoint(x: tail.x + nx * half, y: tail.y + ny * half))
    path.addLine(to: CGPoint(x: tail.x - nx * half, y: tail.y - ny * half))
    path.closeSubpath()
    return path
  }
}

private struct ProteinGauge: View {
  let total: Int
  let goalMin: Int
  let goalMax: Int
  let width: CGFloat
  let height: CGFloat
  let lineWidth: CGFloat
  let headlineSize: CGFloat

  private var canvas: CGSize { CGSize(width: width, height: height) }
  private var progress: Double { dialFraction(max(0, total)) }
  private var zoneStart: Double { dialFraction(max(0, goalMin)) }
  private var zoneEnd: Double { max(zoneStart, dialFraction(max(goalMin, goalMax))) }
  private var headline: String { "\(max(0, total))g" }
  private var hub: CGFloat { max(8, lineWidth * 0.9) }

  var body: some View {
    ZStack {
      arc(from: 0, to: 1, color: lime.opacity(0.28))
      if zoneEnd > zoneStart {
        arc(from: zoneStart, to: zoneEnd, color: lime.opacity(0.55))
      }
      if progress > 0.01 {
        arc(from: 0, to: progress, color: lime)
      }
      GaugeNeedle(t: progress, lineWidth: lineWidth)
        .fill(cream)
      Circle()
        .fill(cream)
        .frame(width: hub, height: hub)
        .position(gaugePoint(t: progress, in: canvas, lineWidth: lineWidth))
      ForEach(dialMarks, id: \.self) { mark in
        Text("\(mark)")
          .font(.system(size: max(8, width * 0.055), weight: .bold, design: .rounded))
          .foregroundStyle(cream.opacity(0.78))
          .position(
            gaugePoint(
              t: dialFraction(mark),
              in: canvas,
              lineWidth: lineWidth,
              radiusOffset: gaugeGeometry(in: canvas, lineWidth: lineWidth).labelGap * 0.72
            )
          )
      }
      Text(headline)
        .contentTransition(.numericText(countsDown: false))
        .font(.system(size: headlineSize, weight: .bold, design: .rounded))
        .foregroundStyle(cream)
        .minimumScaleFactor(0.6)
        .lineLimit(1)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
        .padding(.bottom, max(1, lineWidth * 0.2))
    }
    .frame(width: width, height: height)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(max(0, total)) grams eaten. Goal \(goalMin) to \(goalMax) grams.")
  }

  private func arc(from: Double, to: Double, color: Color) -> some View {
    GaugeArc(from: from, to: to, lineWidth: lineWidth)
      .stroke(color, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
  }
}

private struct CalorieReadout: View {
  let eaten: Int
  let goal: Int?
  var wheel: CGFloat
  var width: CGFloat

  private var safeEaten: Int { max(0, eaten) }
  private var target: Int? {
    guard let goal, goal > 0 else { return nil }
    return goal
  }
  private var left: Int? {
    guard let target else { return nil }
    return max(0, target - safeEaten)
  }

  var body: some View {
    Group {
      if let target, let left, wheel > 0, String(left).count <= 4 {
        wheelStack(left: left, goal: target)
      } else if let target, let left {
        textStack(title: "CALORIES", value: grouped(left), detail: "\(grouped(safeEaten)) of \(grouped(target))")
      } else {
        textStack(title: "CALORIES", value: grouped(safeEaten), detail: "eaten today")
      }
    }
    .frame(width: width)
    .clipped()
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(accessibilityText)
  }

  private var accessibilityText: String {
    if let target, let left {
      return "\(left) calories left. \(safeEaten) of \(target) eaten."
    }
    return "\(safeEaten) calories eaten today."
  }

  private func wheelStack(left: Int, goal: Int) -> some View {
    let raw = String(left)
    let padded = raw.count < 4 ? String(repeating: "0", count: 4 - raw.count) + raw : raw
    return VStack(spacing: 4) {
      Text("CALORIES")
        .font(.system(size: max(8, wheel * 0.42), weight: .heavy))
        .tracking(0.6)
        .foregroundStyle(cream.opacity(0.78))
        .lineLimit(1)
        .minimumScaleFactor(0.7)
      HStack(spacing: 3) {
        ForEach(Array(padded.enumerated()), id: \.offset) { _, digit in
          Text(String(digit))
            .contentTransition(.numericText(countsDown: false))
            .font(.system(size: wheel * 0.82, weight: .bold, design: .rounded))
            .foregroundStyle(.white)
            .frame(width: wheel + 4, height: wheel + 10)
            .background(
              RoundedRectangle(cornerRadius: 5, style: .continuous)
                .fill(Color.black.opacity(0.22))
            )
            .overlay(
              RoundedRectangle(cornerRadius: 5, style: .continuous)
                .stroke(cream.opacity(0.16), lineWidth: 1)
            )
            .overlay(alignment: .center) {
              Rectangle().fill(Color.black.opacity(0.4)).frame(height: 1)
            }
        }
      }
      Text("\(grouped(safeEaten)) of \(grouped(goal)) eaten")
        .font(.system(size: max(9, wheel * 0.5), weight: .medium, design: .rounded))
        .foregroundStyle(muted)
        .lineLimit(1)
        .minimumScaleFactor(0.6)
    }
  }

  private func textStack(title: String, value: String, detail: String) -> some View {
    VStack(spacing: 2) {
      Text(title)
        .font(.system(size: 9, weight: .heavy))
        .tracking(0.4)
        .foregroundStyle(cream.opacity(0.78))
        .lineLimit(1)
        .minimumScaleFactor(0.7)
      Text(value)
        .contentTransition(.numericText(countsDown: false))
        .font(.system(size: wheel > 0 ? wheel + 8 : 18, weight: .bold, design: .rounded))
        .foregroundStyle(cream)
        .lineLimit(1)
        .minimumScaleFactor(0.5)
      Text(detail)
        .font(.system(size: 10, weight: .medium, design: .rounded))
        .foregroundStyle(muted)
        .lineLimit(2)
        .multilineTextAlignment(.center)
        .minimumScaleFactor(0.7)
    }
  }
}

private struct LockQuickLogRow: View {
  /// Protein and calories: recent foods only. Protein alone: +20, +30, and Custom.
  let showsCalories: Bool
  let recents: [WidgetRecentFood]
  let metrics: LockMetrics

  private var foods: [WidgetRecentFood] {
    Array(recents.prefix(3)).filter { !$0.name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && $0.grams > 0 }
  }

  var body: some View {
    HStack(spacing: metrics.itemSpacing) {
      if showsCalories {
        if foods.isEmpty {
          Text("No recent foods yet")
            .font(.system(size: metrics.buttonFont, weight: .medium, design: .rounded))
            .foregroundStyle(muted)
            .lineLimit(1)
            .minimumScaleFactor(0.8)
            .frame(maxWidth: .infinity, minHeight: metrics.buttonHeight)
        } else {
          ForEach(Array(foods.enumerated()), id: \.offset) { _, food in
            Button(intent: LogRecentFoodLiveIntent(name: food.name, grams: food.grams, calories: food.calories)) {
              foodLabel(food)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Log \(food.name), \(food.grams) grams")
          }
        }
      } else {
        gramButton(20)
        gramButton(30)
        Link(destination: link("log/quick-add")) {
          Text("Custom +")
            .font(.system(size: metrics.buttonFont, weight: .semibold, design: .rounded))
            .foregroundStyle(cream)
            .lineLimit(1)
            .minimumScaleFactor(0.8)
            .frame(maxWidth: .infinity, minHeight: metrics.buttonHeight)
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
        .frame(maxWidth: .infinity, minHeight: metrics.buttonHeight)
        .background(Capsule().fill(lime))
    }
    .buttonStyle(.plain)
    .accessibilityLabel("Add \(grams) grams of protein")
  }

  private func foodLabel(_ food: WidgetRecentFood) -> some View {
    VStack(spacing: 0) {
      Text(food.name)
        .font(.system(size: max(11, metrics.buttonFont - 1), weight: .heavy, design: .rounded))
        .lineLimit(1)
        .minimumScaleFactor(0.7)
      Text("+\(food.grams)g")
        .font(.system(size: max(10, metrics.buttonFont - 2), weight: .semibold, design: .rounded))
        .lineLimit(1)
    }
    .foregroundStyle(forest)
    .frame(maxWidth: .infinity, minHeight: metrics.buttonHeight)
    .background(Capsule().fill(lime))
  }
}

private struct LockScreenBanner: View {
  let state: ProteinActivityAttributes.ContentState
  let metrics: LockMetrics

  private var showsCalories: Bool {
    state.showCalories == true || (state.calorieGoal ?? 0) > 0
  }

  private func gauge(scale: CGFloat) -> some View {
    ProteinGauge(
      total: state.total,
      goalMin: state.goalMin,
      goalMax: state.goalMax,
      width: metrics.gaugeWidth * scale,
      height: metrics.gaugeHeight * scale,
      lineWidth: metrics.lineWidth,
      headlineSize: metrics.headline
    )
  }

  private var camera: some View {
    Link(destination: link("log/photo")) {
      Image(systemName: "camera.fill")
        .font(.system(size: metrics.camera * 0.38, weight: .semibold))
        .foregroundStyle(forest)
        .frame(width: metrics.camera, height: metrics.camera)
        .background(Circle().fill(lime))
    }
    .accessibilityLabel("Snap meal")
  }

  var body: some View {
    VStack(alignment: .leading, spacing: metrics.sectionSpacing) {
      ZStack(alignment: .bottomTrailing) {
        Group {
          if showsCalories {
            HStack(alignment: .center, spacing: metrics.itemSpacing) {
              gauge(scale: 1)
              CalorieReadout(
                eaten: state.calories ?? 0,
                goal: state.calorieGoal,
                wheel: metrics.wheel,
                width: metrics.calorieWidth
              )
            }
            .frame(maxWidth: .infinity)
          } else {
            gauge(scale: 1.28)
              .frame(maxWidth: .infinity)
          }
        }
        camera
      }
      LockQuickLogRow(
        showsCalories: state.showCalories == true,
        recents: state.recents ?? [],
        metrics: metrics
      )
    }
    .padding(.horizontal, metrics.horizontalPadding)
    .padding(.vertical, metrics.verticalPadding)
    .frame(maxWidth: metrics.maxContentWidth)
    .frame(maxWidth: .infinity, alignment: .center)
    .frame(idealWidth: metrics.idealWidth, alignment: .leading)
  }
}

private func grouped(_ value: Int) -> String {
  let formatter = NumberFormatter()
  formatter.numberStyle = .decimal
  return formatter.string(from: NSNumber(value: value)) ?? "\(value)"
}

// MARK: - Lock screen Live Activity

struct ProteinLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: ProteinActivityAttributes.self) { context in
      ViewThatFits(in: .horizontal) {
        LockScreenBanner(state: context.state, metrics: .wide)
        LockScreenBanner(state: context.state, metrics: .roomy)
        LockScreenBanner(state: context.state, metrics: .regular)
        LockScreenBanner(state: context.state, metrics: .compact)
      }
      .activityBackgroundTint(forest)
      .activitySystemActionForegroundColor(cream)
      .widgetURL(link("today"))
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
      .widgetURL(link("log/photo"))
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
    .result(opensIntent: OpenURLIntent(link("log/photo")))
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
