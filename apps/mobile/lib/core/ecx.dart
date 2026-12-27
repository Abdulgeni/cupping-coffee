import 'package:cupping_protocols/cupping_protocols.dart' show Json;

import 'green.dart';
import 'words.dart';

/// The grade that the Ethiopia Commodity Exchange would give, calculated here. It is not an
/// official grade. The website has the same rules in `packages/contracts/src/ecx.ts`, and its
/// `test/ecx.json` checks both.

const ecxKinds = {'washed': 'Washed', 'unwashed': 'Natural'};

const ecxParts = {
  'primary': 'Primary defects',
  'secondary': 'Secondary defects',
  'shape': 'Shape and make',
  'color': 'Color',
  'odor': 'Smell',
  'cleanness': 'Clean cup',
  'acidity': 'Acidity',
  'body': 'Body',
  'flavor': 'Flavor',
};

typedef EcxStep = ({String name, int points});

/// The parts that somebody judges with a word. The best word comes first.
const Map<String, Map<String, EcxStep>> ecxSteps = {
  'shape': {
    'veryGood': (name: 'Very good', points: 5),
    'good': (name: 'Good', points: 4),
    'fairlyGood': (name: 'Fairly good', points: 3),
    'average': (name: 'Average', points: 2),
    'small': (name: 'Small', points: 1),
  },
  'color': {
    'bluish': (name: 'Bluish', points: 5),
    'grayish': (name: 'Grayish', points: 4),
    'greenish': (name: 'Greenish', points: 3),
    'coated': (name: 'Coated', points: 2),
    'faded': (name: 'Faded', points: 1),
  },
  'odor': {
    'clean': (name: 'Clean', points: 10),
    'fairlyClean': (name: 'Fairly clean', points: 8),
    'trace': (name: 'Trace', points: 6),
    'light': (name: 'Light', points: 4),
    'moderate': (name: 'Moderate', points: 2),
    'strong': (name: 'Strong', points: 1),
  },
  'cleanness': {
    'clean': (name: 'Clean', points: 15),
    'fairlyClean': (name: 'Fairly clean', points: 12),
    'one': (name: '1 bad cup', points: 9),
    'two': (name: '2 bad cups', points: 6),
    'three': (name: '3 bad cups', points: 3),
    'more': (name: 'More than 3', points: 1),
  },
  'acidity': {
    'pointed': (name: 'Pointed', points: 15),
    'mediumPointed': (name: 'Medium pointed', points: 12),
    'medium': (name: 'Medium', points: 9),
    'light': (name: 'Light', points: 6),
    'lacking': (name: 'Lacking', points: 3),
    'none': (name: 'Not detected', points: 1),
  },
  'body': {
    'full': (name: 'Full', points: 15),
    'mediumFull': (name: 'Medium full', points: 12),
    'medium': (name: 'Medium', points: 9),
    'light': (name: 'Light', points: 6),
    'thin': (name: 'Thin', points: 3),
    'none': (name: 'Not detected', points: 1),
  },
  'flavor': {
    'good': (name: 'Good', points: 15),
    'fairlyGood': (name: 'Fairly good', points: 12),
    'average': (name: 'Average', points: 9),
    'fair': (name: 'Fair', points: 6),
    'commonish': (name: 'Commonish', points: 3),
    'none': (name: 'Not detected', points: 1),
  },
};

const _cup = ['cleanness', 'acidity', 'body', 'flavor'];

/// The most that still earns the points beside it. Everything above earns one point.
typedef _Bands = List<(int, int)>;
const _Bands _primaryWashed = [(1, 10), (5, 8), (10, 6), (15, 4), (20, 2)];
const _Bands _secondaryWashed = [(5, 10), (8, 8), (10, 6), (12, 4), (14, 2)];

/// Natural coffee has the same table for both, but one counts beans and one is in percent.
const _Bands _unwashed = [(5, 15), (10, 12), (15, 9), (20, 6), (25, 3)];

int _inBands(_Bands bands, num value) {
  for (final (most, points) in bands) {
    if (value <= most) return points;
  }
  return 1;
}

/// The lowest total of each grade, from the best one down.
const ecxGrades = [('1', 85), ('2', 75), ('3', 63), ('4', 47), ('5', 31), ('UG', 0)];

/// What one person found. Null means that nobody judged it yet, because the raw beans are
/// often judged a day before the cup.
final class EcxSheet {
  const EcxSheet({
    required this.isWashed,
    this.primary,
    this.secondaryGrams,
    this.steps = const {},
    this.moisture,
    this.screen14,
    this.remarks = '',
  });

  EcxSheet.fromJson(Json json)
    : isWashed = json['kind'] == 'washed',
      primary = json['primary'] as int?,
      secondaryGrams = (json['secondaryGrams'] as num?)?.toDouble(),
      steps = {
        for (final part in ecxSteps.keys)
          if (json[part] case final String step) part: step,
      },
      moisture = (json['moisture'] as num?)?.toDouble(),
      screen14 = (json['screen14'] as num?)?.toDouble(),
      remarks = json['remarks'] as String;

  final bool isWashed;

  /// Beans with a primary defect in the sample of 350 g.
  final int? primary;

  /// The weight of the beans with a secondary defect.
  final double? secondaryGrams;

  /// The chosen word, by part.
  final Map<String, String> steps;
  final double? moisture;

  /// Percent of the weight that stays on screen 14 or larger.
  final double? screen14;
  final String remarks;

  Json toJson() => {
    'kind': isWashed ? 'washed' : 'unwashed',
    'primary': primary,
    'secondaryGrams': secondaryGrams,
    for (final part in ecxSteps.keys) part: steps[part],
    'moisture': moisture,
    'screen14': screen14,
    'remarks': remarks,
  };

  List<String> get _raw => [
    'primary',
    'secondary',
    if (isWashed) ...['shape', 'color'],
    'odor',
  ];
  List<String> get parts => [..._raw, ..._cup];

  double? get secondaryShare => switch (secondaryGrams) {
    final grams? => grams * 100 / sampleGrams,
    null => null,
  };

  /// The most points that a part can earn.
  int mostOf(String part) => switch (part) {
    'primary' || 'secondary' => isWashed ? 10 : 15,
    _ => ecxSteps[part]!.values.first.points,
  };

  int? pointsOf(String part) => switch (part) {
    'primary' => switch (primary) {
      final beans? => _inBands(isWashed ? _primaryWashed : _unwashed, beans),
      null => null,
    },
    'secondary' => switch (secondaryShare) {
      final share? => _inBands(isWashed ? _secondaryWashed : _unwashed, share),
      null => null,
    },
    _ => ecxSteps[part]![steps[part]]?.points,
  };

  int _sum(List<String> some) => some.fold(0, (sum, part) => sum + (pointsOf(part) ?? 0));
  int get raw => _sum(_raw);
  int get cup => _sum(_cup);
  int get total => raw + cup;
  List<String> get missing => [
    for (final part in parts)
      if (pointsOf(part) == null) part,
  ];

  /// Null until every part is judged.
  String? get grade =>
      missing.isEmpty ? ecxGrades.firstWhere((grade) => total >= grade.$2).$1 : null;

  /// Whether it can go on to the specialty assessment of the ECX. Grade 2 also needs more
  /// than 45 points in the cup.
  bool? get isForSpecialty => switch (grade) {
    null => null,
    '1' || '3' => true,
    '2' => cup > 45,
    _ => false,
  };

  bool get isTooWet => (moisture ?? 0) > 11.5;
  bool get isTooSmall => (screen14 ?? 100) < 85;

  String get title => switch (grade) {
    final grade? => gradeName(grade),
    null => 'Not complete yet',
  };

  String get about => grade == null
      ? 'Still missing: ${missing.map((part) => ecxParts[part]!.toLowerCase()).join(', ')}.'
      : '$total of 100 points';

  /// What stands on the sheet for one part, such as "28 g, 8%".
  String sayPart(String part) => switch (part) {
    'primary' => primary == null ? '' : plural(primary!, 'bean'),
    'secondary' =>
      secondaryGrams == null ? '' : '${amount(secondaryGrams!)} g, ${amount(secondaryShare!)}%',
    _ => ecxSteps[part]![steps[part]]?.name ?? '',
  };

  /// What the ECX would not take for export.
  List<String> get problems => [
    if (isTooWet) 'The moisture is ${_exact(moisture!)}%. The ECX allows at most 11.5% for export.',
    if (isTooSmall)
      'Only ${_exact(screen14!)}% of the weight stays on screen 14. '
          'The ECX asks for at least 85%.',
  ];

  /// What else the lab should know.
  List<String> get notes => [
    if (isForSpecialty ?? false)
      'It can go on to the specialty assessment of the ECX.'
    else if (grade == '2')
      'Grade 2 needs more than 45 points in the cup for the specialty assessment.',
    if (remarks.isNotEmpty) remarks,
  ];
}

/// A sheet is never changed. A corrected or completed one is a new one, and the newest counts.
final class EcxGrading {
  const EcxGrading({required this.id, required this.gradedAt, required this.sheet, this.gradedBy});

  EcxGrading.fromJson(Json json)
    : id = json['id'] as String,
      gradedAt = DateTime.parse(json['gradedAt'] as String),
      gradedBy = json['gradedBy'] as String?,
      sheet = EcxSheet.fromJson(json['sheet'] as Json);

  final String id;
  final DateTime gradedAt;
  final String? gradedBy;
  final EcxSheet sheet;

  String get whoAndWhen => '${dateOf(gradedAt)}${gradedBy == null ? '' : ', by $gradedBy'}.';
}

/// The primary defects of the ECX, among the ones that the SCA form counts.
const _primaryInGreen = ['fullBlack', 'fullSour', 'fungus', 'foreign', 'severeInsect'];

/// What a grading of the green beans knows already, so nobody counts the same beans twice.
({int primary, double? moisture, double? screen14}) knownFrom(Green green) {
  final grams = green.grams.values.fold(0.0, (sum, grams) => sum + grams);
  final share = grams == 0 ? null : (grams - (green.grams['below'] ?? 0)) / grams;
  return (
    primary: _primaryInGreen.fold(0, (sum, id) => sum + (green.beans[id] ?? 0)),
    moisture: green.moisture,
    screen14: share == null ? null : (share * 1000).round() / 10,
  );
}

String _exact(double value) => value == value.roundToDouble() ? '${value.round()}' : '$value';

/// The form exactly as it is typed. The keys are the names of the fields.
final class EcxDraft {
  EcxDraft([Map<String, String>? texts]) : texts = {...?texts};

  /// A new sheet starts with what the grading of the green beans found already. The ECX has no
  /// table for honey coffee and the others, so there a person has to choose.
  factory EcxDraft.fresh(String process, Green? green) {
    final known = green == null ? null : knownFrom(green);
    return EcxDraft({
      if (process == 'washed') 'kind': 'washed',
      if (process == 'natural') 'kind': 'unwashed',
      if (known != null) 'primary': '${known.primary}',
      if (known?.moisture case final value?) 'moisture': _exact(value),
      if (known?.screen14 case final value?) 'screen14': _exact(value),
    });
  }

  EcxDraft.of(EcxSheet sheet)
    : texts = {
        'kind': sheet.isWashed ? 'washed' : 'unwashed',
        if (sheet.primary case final value?) 'primary': '$value',
        if (sheet.secondaryGrams case final value?) 'secondaryGrams': _exact(value),
        ...sheet.steps,
        if (sheet.moisture case final value?) 'moisture': _exact(value),
        if (sheet.screen14 case final value?) 'screen14': _exact(value),
        if (sheet.remarks.isNotEmpty) 'remarks': sheet.remarks,
      };

  final Map<String, String> texts;

  String operator [](String key) => texts[key] ?? '';
  void operator []=(String key, String value) =>
      value.isEmpty ? texts.remove(key) : texts[key] = value;

  /// What the server gets, or what is wrong in words.
  ({EcxSheet? sheet, String? problem}) check() {
    ({EcxSheet? sheet, String? problem}) wrong(String problem) => (sheet: null, problem: problem);
    if (this['kind'].isEmpty) return wrong('Choose washed or natural.');
    final beans = this['primary'].trim();
    final primary = int.tryParse(beans);
    if (beans.isNotEmpty && (primary == null || primary < 0 || primary > 3000)) {
      return wrong('Check the primary defects. It has to be a whole number of beans.');
    }
    final numbers = <String, double>{};
    for (final (key, name, most) in const [
      ('secondaryGrams', 'weight of the secondary defects', 350),
      ('moisture', 'moisture', 40),
      ('screen14', 'part on screen 14', 100),
    ]) {
      final text = this[key].trim().replaceFirst(',', '.');
      if (text.isEmpty) continue;
      final value = double.tryParse(text);
      if (value == null || !(value >= 0 && value <= most)) {
        return wrong('Check the $name. It has to be a number from 0 to $most.');
      }
      numbers[key] = value;
    }
    final isWashed = this['kind'] == 'washed';
    return (
      sheet: EcxSheet(
        isWashed: isWashed,
        primary: primary,
        secondaryGrams: numbers['secondaryGrams'],
        steps: {
          for (final MapEntry(key: part, value: words) in ecxSteps.entries)
            // The ECX does not judge these for natural coffee.
            if (words.containsKey(this[part]) && (isWashed || part != 'shape' && part != 'color'))
              part: this[part],
        },
        moisture: numbers['moisture'],
        screen14: numbers['screen14'],
        remarks: this['remarks'].trim(),
      ),
      problem: null,
    );
  }
}
