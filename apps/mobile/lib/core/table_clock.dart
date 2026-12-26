import 'recipe.dart';

/// What to do at each minute of a cupping. Every coffee has its own clock, because the water
/// reaches the last bowls of a table minutes after the first ones. The website has the same
/// rules in `packages/contracts/src/clock.ts`, and its `test/clock.json` checks both.

const _breaking = Duration(minutes: 1);
const tasteAfter = Duration(minutes: 8);
const _coldAfter = Duration(minutes: 60);

enum Stage { dry, steeping, breaking, cooling, tasting, cold }

/// [left] is the time until the next stage. It is zero when nothing follows.
typedef CoffeeClock = ({Stage stage, Duration elapsed, Duration left});

CoffeeClock coffeeClock(Recipe recipe, DateTime? pouredAt, DateTime now) {
  if (pouredAt == null) return (stage: Stage.dry, elapsed: Duration.zero, left: Duration.zero);
  final since = now.difference(pouredAt);
  final elapsed = since.isNegative ? Duration.zero : since;
  final breakAt = Duration(minutes: recipe.breakAfter);
  for (final (stage, end) in [
    (Stage.steeping, breakAt),
    (Stage.breaking, breakAt + _breaking),
    (Stage.cooling, tasteAfter),
    (Stage.tasting, _coldAfter),
  ]) {
    if (elapsed < end) return (stage: stage, elapsed: elapsed, left: end - elapsed);
  }
  return (stage: Stage.cold, elapsed: elapsed, left: Duration.zero);
}

/// How far a coffee is on the way to the next thing to do, from 0 to 1.
double shareOf(Recipe recipe, CoffeeClock clock) {
  final breakAt = Duration(minutes: recipe.breakAfter);
  final wait = switch (clock.stage) {
    Stage.steeping => breakAt,
    Stage.cooling => tasteAfter - breakAt - _breaking,
    Stage.dry => null,
    _ => Duration.zero,
  };
  if (wait == null) return 0;
  return wait == Duration.zero ? 1 : 1 - clock.left.inMilliseconds / wait.inMilliseconds;
}

enum StepKind { smell, pour, breakCrust, waitToBreak, waitToTaste, taste, cold }

/// The coffees are in the order of the table.
typedef TableStep = ({StepKind what, List<String> ids, Duration left});
typedef Bowls = ({String id, String code, DateTime? pouredAt});

/// The one thing that matters most at the table. Breaking comes first, because it cannot wait.
TableStep tableStep(Recipe recipe, List<Bowls> table, DateTime now) {
  final clocks = [
    for (final coffee in table) (id: coffee.id, clock: coffeeClock(recipe, coffee.pouredAt, now)),
  ];
  List<String> at(Stage stage) => [
    for (final (:id, :clock) in clocks)
      if (clock.stage == stage) id,
  ];
  ({String id, CoffeeClock clock})? first(Stage stage) {
    final all = clocks.where((one) => one.clock.stage == stage);
    return all.isEmpty ? null : all.reduce((a, b) => b.clock.left < a.clock.left ? b : a);
  }

  TableStep step(StepKind what, List<String> ids, [Duration left = Duration.zero]) =>
      (what: what, ids: ids, left: left);
  final dry = at(Stage.dry);
  final breaking = at(Stage.breaking);
  final tasting = at(Stage.tasting);
  if (breaking.isNotEmpty) return step(StepKind.breakCrust, breaking);
  if (dry.length == table.length) return step(StepKind.smell, dry);
  if (dry.isNotEmpty) return step(StepKind.pour, [dry.first]);
  if (first(Stage.steeping) case final next?) {
    return step(StepKind.waitToBreak, [next.id], next.clock.left);
  }
  if (tasting.isNotEmpty) return step(StepKind.taste, tasting);
  if (first(Stage.cooling) case final next?) {
    return step(StepKind.waitToTaste, [next.id], next.clock.left);
  }
  return step(StepKind.cold, at(Stage.cold));
}

/// 4:07. A time that still runs down is rounded up, so 0:00 means that it is over.
String showMinutes(Duration time, {bool isLeft = false}) {
  final seconds = isLeft ? (time.inMilliseconds / 1000).ceil() : time.inSeconds;
  return '${seconds ~/ 60}:${'${seconds % 60}'.padLeft(2, '0')}';
}

/// "390 and 598". Four codes or more would fill the screen, and the bowls show them too.
String _codesOf(List<Bowls> table, List<String> ids) {
  if (ids.length > 3) return ids.length == table.length ? 'all coffees' : '${ids.length} coffees';
  final codes = [
    for (final coffee in table)
      if (ids.contains(coffee.id)) coffee.code,
  ];
  return codes.length < 2
      ? codes.join()
      : '${codes.take(codes.length - 1).join(', ')} and ${codes.last}';
}

/// The big words on the clock, and what to know about them.
({String big, String small}) sayStep(Recipe recipe, List<Bowls> table, DateTime now) {
  final (:what, :ids, :left) = tableStep(recipe, table, now);
  final codes = _codesOf(table, ids);
  return switch (what) {
    StepKind.smell => (big: 'Smell the dry coffee', small: 'Then pour. $recipe.'),
    StepKind.pour => (big: 'Pour $codes', small: _nextBreak(recipe, table, now) ?? '$recipe.'),
    StepKind.breakCrust => (
      big: 'Break $codes',
      small: 'Push the crust back three times, and smell it as it opens.',
    ),
    StepKind.waitToBreak => (big: showMinutes(left, isLeft: true), small: 'Then break $codes.'),
    StepKind.waitToTaste => (
      big: showMinutes(left, isLeft: true),
      small: 'Skim the bowls. Then taste $codes.',
    ),
    StepKind.taste => (
      big: 'Taste $codes',
      small: 'Go around again while the bowls cool. The taste changes.',
    ),
    StepKind.cold => (big: 'The bowls are cold', small: 'Finish your sheets.'),
  };
}

String? _nextBreak(Recipe recipe, List<Bowls> table, DateTime now) {
  // Without the dry ones, the next step is the next crust.
  final poured = [...table.where((coffee) => coffee.pouredAt != null)];
  if (poured.isEmpty) return null;
  final next = tableStep(recipe, poured, now);
  return next.what == StepKind.waitToBreak
      ? 'Break ${_codesOf(table, next.ids)} in ${showMinutes(next.left, isLeft: true)}.'
      : null;
}

/// What to do with one coffee, in a few words.
String sayStage(CoffeeClock clock) => switch (clock.stage) {
  Stage.dry => 'Smell it dry',
  Stage.steeping => 'Break in ${showMinutes(clock.left, isLeft: true)}',
  Stage.breaking => 'Break it now',
  Stage.cooling => 'Taste in ${showMinutes(clock.left, isLeft: true)}',
  Stage.tasting => 'Taste, ${showMinutes(clock.elapsed)}',
  Stage.cold => 'Cold',
};

/// The line on the sheet of one cupper. Another coffee comes first when its crust is due.
({String text, bool isDue}) guide(Recipe recipe, List<Bowls> table, String coffeeId, DateTime now) {
  final step = tableStep(recipe, table, now);
  final isDue = step.what == StepKind.breakCrust;
  if (isDue && !step.ids.contains(coffeeId)) {
    return (text: 'Break ${_codesOf(table, step.ids)} now', isDue: true);
  }
  final mine = table.firstWhere((coffee) => coffee.id == coffeeId);
  return (text: sayStage(coffeeClock(recipe, mine.pouredAt, now)), isDue: isDue);
}
