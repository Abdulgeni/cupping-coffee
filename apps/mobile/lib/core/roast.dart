import 'package:cupping_protocols/cupping_protocols.dart' show Json;

import 'words.dart';

/// Roasting a sample for the table, by SCA standard 102-2024. The website has the same rules
/// in `packages/contracts/src/roast.ts`, and its `test/roast.json` checks both.

const roastColor = 63;

/// The standard gives no tolerance. This is the one of the SCA protocol before it.
const _tolerance = 1;

bool isColorOff(double color) => (color - roastColor).abs() > _tolerance;
const restFrom = Duration(hours: 8);
const restUntil = Duration(hours: 24);

const roastProblems = {
  'underdeveloped': 'Underdeveloped: tastes of grass or grain',
  'burnt': 'Burnt: dark or oily spots, or dark tips',
  'baked': 'Baked: roasted too slowly, tastes flat',
};

/// How a sample was roasted. Null means that nobody measured it.
final class Roast {
  const Roast({
    this.greenGrams,
    this.roastedGrams,
    this.seconds,
    this.firstCrack,
    this.color,
    this.problems = const [],
    this.remarks = '',
  });

  Roast.fromJson(Json json)
    : greenGrams = (json['greenGrams'] as num?)?.toDouble(),
      roastedGrams = (json['roastedGrams'] as num?)?.toDouble(),
      seconds = json['seconds'] as int?,
      firstCrack = json['firstCrack'] as int?,
      color = (json['color'] as num?)?.toDouble(),
      problems = (json['problems'] as List<dynamic>).cast<String>().toList(),
      remarks = json['remarks'] as String;

  final double? greenGrams;
  final double? roastedGrams;

  /// From putting the beans in to letting them out.
  final int? seconds;

  /// Seconds from the start to the first crack.
  final int? firstCrack;

  /// Agtron Gourmet, of ground coffee. It is measured later than the rest.
  final double? color;
  final List<String> problems;
  final String remarks;

  Json toJson() => {
    'greenGrams': greenGrams,
    'roastedGrams': roastedGrams,
    'seconds': seconds,
    'firstCrack': firstCrack,
    'color': color,
    'problems': problems,
    'remarks': remarks,
  };

  /// The part of the weight that was lost, from 0 to 1.
  double? get weightLoss => switch ((greenGrams, roastedGrams)) {
    (final green?, final roasted?) => 1 - roasted / green,
    _ => null,
  };

  /// The part of the time that came after the first crack, from 0 to 1.
  double? get development => switch ((seconds, firstCrack)) {
    (final seconds?, final crack?) => 1 - crack / seconds,
    _ => null,
  };

  /// Everything that is known about it, in the same order as on the website.
  List<(String, String)> get facts => [
    if (seconds case final seconds?) ('Roast time', '${showTime(seconds)} minutes'),
    if (firstCrack case final crack?) ('First crack', 'at ${showTime(crack)}'),
    if (development case final part?) ('After first crack', '${_percent(part)} of the time'),
    if (greenGrams case final green?) ('Weight', '${short(green)} g of green beans'),
    if (weightLoss case final loss?) ('Weight loss', _percent(loss)),
  ];
}

String _percent(double part) => '${(part * 100).toStringAsFixed(1)}%';

/// 63 and 61.5, without a zero at the end.
String short(double value) => value == value.roundToDouble() ? '${value.round()}' : '$value';

/// 9:30
String showTime(int seconds) => '${seconds ~/ 60}:${'${seconds % 60}'.padLeft(2, '0')}';

/// 9:30 is 570 seconds, and 9 is nine minutes. Null for anything else.
int? readTime(String text) {
  final found = RegExp(r'^(\d{1,2})(?:[:.](\d{2}))?$').firstMatch(text.trim());
  final seconds = int.parse(found?.group(2) ?? '0');
  return found == null || seconds > 59 ? null : int.parse(found.group(1)!) * 60 + seconds;
}

String _list(List<String> words) => words.length < 2
    ? words.join()
    : '${words.take(words.length - 1).join(', ')} and ${words.last}';

enum Rest { fresh, ready, old }

Rest restOf(DateTime roastedAt, DateTime at) {
  final rest = at.difference(roastedAt);
  if (rest < restFrom) return Rest.fresh;
  return rest <= restUntil ? Rest.ready : Rest.old;
}

/// Whole hours, rounded down.
int restHours(DateTime roastedAt, DateTime at) {
  final hours = at.difference(roastedAt).inHours;
  return hours < 0 ? 0 : hours;
}

enum SampleState { bad, fresh, ready, old }

/// One roast of a lot.
final class SampleRoast {
  const SampleRoast({
    required this.id,
    required this.roastedAt,
    required this.roast,
    this.roastedBy,
  });

  SampleRoast.fromJson(Json json)
    : id = json['id'] as String,
      roastedAt = DateTime.parse(json['roastedAt'] as String),
      roastedBy = json['roastedBy'] as String?,
      roast = Roast.fromJson(json['roast'] as Json);

  final String id;

  /// When the beans came out.
  final DateTime roastedAt;
  final String? roastedBy;
  final Roast roast;

  /// Whether it can go on a table now.
  ({SampleState state, String title, String text}) judge(DateTime now) {
    final best = momentOf(roastedAt.add(restUntil));
    if (roast.problems.isNotEmpty) {
      return (
        state: SampleState.bad,
        title: 'Do not cup this roast',
        text: 'It is ${_list(roast.problems)}. The SCA asks to roast the sample again.',
      );
    }
    return switch (restOf(roastedAt, now)) {
      Rest.fresh => (
        state: SampleState.fresh,
        title: 'Still resting',
        text: 'It is ready from ${momentOf(roastedAt.add(restFrom))} until $best.',
      ),
      Rest.ready => (state: SampleState.ready, title: 'Ready to cup', text: 'Cup it before $best.'),
      Rest.old => (
        state: SampleState.old,
        title: 'Past 24 hours',
        text: now.difference(roastedAt) > const Duration(days: 7)
            ? 'Roast a fresh sample before the next table.'
            : 'It was ready until $best. Roast a fresh sample, or the report will name the '
                  'longer rest.',
      ),
    };
  }

  /// Roasted 26 December, 14:05, 19 hours ago
  String sayRoasted(DateTime now) {
    final hours = restHours(roastedAt, now);
    final ago = switch (hours) {
      >= 48 => '${plural(hours ~/ 24, 'day')} ago',
      > 0 => '${plural(hours, 'hour')} ago',
      _ => 'just now',
    };
    return 'Roasted ${momentOf(roastedAt)}, $ago';
  }

  /// One sentence for the results. Empty when the sample keeps to the standard. The rest is
  /// only judged when it is known when the water went in.
  String sayDeviations(DateTime? cuppedAt) {
    final color = roast.color;
    final parts = [
      if (roast.problems.isNotEmpty) 'the roast was ${_list(roast.problems)}',
      if (color != null && isColorOff(color))
        'the color was ${short(color)}, not $roastColor',
      if (cuppedAt != null && restOf(roastedAt, cuppedAt) != Rest.ready)
        'it rested ${plural(restHours(roastedAt, cuppedAt), 'hour')}, not 8 to 24',
    ];
    return parts.isEmpty ? '' : 'Outside the SCA standard: ${parts.join('; ')}.';
  }
}

/// The form exactly as it is typed, and its timer. The keys are the names of the fields.
/// `startedAt` and `roastedAt` are milliseconds on the clock of this phone.
final class RoastDraft {
  RoastDraft([Map<String, String>? texts]) : texts = {...?texts};

  RoastDraft.of(SampleRoast sample, Duration ahead)
    : texts = {
        'roastedAt': '${sample.roastedAt.subtract(ahead).millisecondsSinceEpoch}',
        if (sample.roast.seconds case final value?) 'time': showTime(value),
        if (sample.roast.firstCrack case final value?) 'firstCrack': showTime(value),
        if (sample.roast.greenGrams case final value?) 'greenGrams': short(value),
        if (sample.roast.roastedGrams case final value?) 'roastedGrams': short(value),
        if (sample.roast.color case final value?) 'color': short(value),
        if (sample.roast.problems.isNotEmpty) 'problems': sample.roast.problems.join(','),
        if (sample.roast.remarks.isNotEmpty) 'remarks': sample.roast.remarks,
      };

  final Map<String, String> texts;

  String operator [](String key) => texts[key] ?? '';
  void operator []=(String key, String value) =>
      value.isEmpty ? texts.remove(key) : texts[key] = value;

  DateTime? _time(String key) => switch (int.tryParse(this[key])) {
    final time? => DateTime.fromMillisecondsSinceEpoch(time),
    null => null,
  };

  /// When the beans went in, for a timer that runs.
  DateTime? get startedAt => _time('startedAt');
  set startedAt(DateTime? time) => this['startedAt'] = '${time?.millisecondsSinceEpoch ?? ''}';
  DateTime? get roastedAt => _time('roastedAt');
  set roastedAt(DateTime? time) => this['roastedAt'] = '${time?.millisecondsSinceEpoch ?? ''}';

  Set<String> get problems => {
    for (final problem in this['problems'].split(','))
      if (roastProblems.containsKey(problem)) problem,
  };
  void toggleProblem(String problem) {
    final chosen = problems;
    if (!chosen.remove(problem)) chosen.add(problem);
    this['problems'] = chosen.join(',');
  }

  /// What the server gets, or what is wrong in words. Without a time, the beans came out [now].
  ({DateTime roastedAt, Roast? roast, String? problem}) check(DateTime now) {
    final at = roastedAt ?? now;
    ({DateTime roastedAt, Roast? roast, String? problem}) wrong(String problem) =>
        (roastedAt: at, roast: null, problem: problem);
    if (startedAt != null) return wrong('The roast is still running. Press \u201cBeans out\u201d.');
    if (at.difference(now) > const Duration(minutes: 1)) {
      return wrong('The beans cannot come out in the future.');
    }

    /// Null when nothing is typed, and [double.nan] when it is not a number in the limits.
    double? number(String key, double low, double high) {
      final text = this[key].trim().replaceFirst(',', '.');
      if (text.isEmpty) return null;
      final value = double.tryParse(text);
      return value == null || !(value >= low && value <= high) ? double.nan : value;
    }

    final green = number('greenGrams', 10, 5000);
    if (green?.isNaN ?? false) {
      return wrong('Check the green beans. The weight is a number from 10 to 5000 g.');
    }
    final roasted = number('roastedGrams', 5, 5000);
    if (roasted != null && !(roasted < (green ?? 0))) {
      return wrong(
        'Check the roasted beans. They have to be lighter than the green ones, so fill in both.',
      );
    }
    final seconds = readTime(this['time']);
    if (this['time'].trim().isNotEmpty && (seconds == null || seconds < 60 || seconds > 3600)) {
      return wrong('Check the roast time. Write it like 9:30.');
    }
    final crack = readTime(this['firstCrack']);
    if (this['firstCrack'].trim().isNotEmpty &&
        (crack == null || crack < 30 || crack >= (seconds ?? 0))) {
      return wrong(
        'Check the first crack. Write it like 7:45. It comes before the end of the roast.',
      );
    }
    final color = number('color', 10, 120);
    if (color?.isNaN ?? false) {
      return wrong('Check the color. It is a number from 10 to 120 on the Agtron Gourmet scale.');
    }
    return (
      roastedAt: at,
      roast: Roast(
        greenGrams: green,
        roastedGrams: roasted,
        seconds: seconds,
        firstCrack: crack,
        color: color,
        problems: [...problems],
        remarks: this['remarks'].trim(),
      ),
      problem: null,
    );
  }
}
