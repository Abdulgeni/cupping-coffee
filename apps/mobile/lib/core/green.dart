import 'package:cupping_protocols/cupping_protocols.dart' show Json;

import 'words.dart';

/// Grading the green beans, by the SCA form for arabica. The website has the same rules in
/// `packages/contracts/src/green.ts`, and its `test/green.json` checks both.

const sampleGrams = 350;
const mostCategory2 = 5;

typedef Defect = ({String id, String name, int category, int perFull});

/// In the order of the SCA. A bean with two defects counts once, for the one that is worse.
const List<Defect> defects = [
  (id: 'fullBlack', name: 'Full black', category: 1, perFull: 1),
  (id: 'fullSour', name: 'Full sour', category: 1, perFull: 1),
  (id: 'driedCherry', name: 'Dried cherry', category: 1, perFull: 1),
  (id: 'fungus', name: 'Fungus damage', category: 1, perFull: 1),
  (id: 'foreign', name: 'Foreign matter', category: 1, perFull: 1),
  (id: 'severeInsect', name: 'Severe insect damage', category: 1, perFull: 5),
  (id: 'partialBlack', name: 'Partial black', category: 2, perFull: 3),
  (id: 'partialSour', name: 'Partial sour', category: 2, perFull: 3),
  (id: 'parchment', name: 'Parchment', category: 2, perFull: 5),
  (id: 'floater', name: 'Floater', category: 2, perFull: 5),
  (id: 'immature', name: 'Immature', category: 2, perFull: 5),
  (id: 'withered', name: 'Withered', category: 2, perFull: 5),
  (id: 'shell', name: 'Shell', category: 2, perFull: 5),
  (id: 'broken', name: 'Broken, chipped or cut', category: 2, perFull: 5),
  (id: 'husk', name: 'Hull or husk', category: 2, perFull: 5),
  (id: 'slightInsect', name: 'Slight insect damage', category: 2, perFull: 10),
];

/// From the largest hole to the smallest. Beans that fall through all of them are `below`.
const screens = ['20', '19', '18', '17', '16', '15', '14', 'below'];
String screenName(String screen) => screen == 'below' ? 'Through 14' : 'Screen $screen';

const colors = {
  'blueGreen': 'Blue-green',
  'bluishGreen': 'Bluish-green',
  'green': 'Green',
  'greenish': 'Greenish',
  'yellowGreen': 'Yellow-green',
  'paleYellow': 'Pale yellow',
  'yellowish': 'Yellowish',
  'brownish': 'Brownish',
};
const _goodColors = {'blueGreen', 'bluishGreen', 'green'};

/// What one person found in 350 g of green beans. Null means that nobody measured it.
final class Green {
  const Green({
    this.beans = const {},
    this.grams = const {},
    this.moisture,
    this.waterActivity,
    this.color,
    this.isOdorClean,
    this.remarks = '',
  });

  Green.fromJson(Json json)
    : beans = (json['defects'] as Json).cast<String, int>(),
      grams = {
        for (final MapEntry(:key, :value) in (json['screens'] as Json).entries)
          key: (value as num).toDouble(),
      },
      moisture = (json['moisture'] as num?)?.toDouble(),
      waterActivity = (json['waterActivity'] as num?)?.toDouble(),
      color = json['color'] as String?,
      isOdorClean = json['isOdorClean'] as bool?,
      remarks = json['remarks'] as String;

  /// By defect. One that nobody found is not here.
  final Map<String, int> beans;

  /// By screen. Empty when nobody sieved the sample.
  final Map<String, double> grams;
  final double? moisture;
  final double? waterActivity;
  final String? color;
  final bool? isOdorClean;
  final String remarks;

  Json toJson() => {
    'defects': beans,
    'screens': grams,
    'moisture': moisture,
    'waterActivity': waterActivity,
    'color': color,
    'isOdorClean': isOdorClean,
    'remarks': remarks,
  };

  int _full(int category) => [
    for (final defect in defects)
      if (defect.category == category) (beans[defect.id] ?? 0) ~/ defect.perFull,
  ].fold(0, (sum, full) => sum + full);

  /// Full defects. They are whole numbers for each kind, and are never rounded up.
  int get category1 => _full(1);
  int get category2 => _full(2);

  /// What is over the limits of the SCA. Things that nobody measured are not in it.
  List<Reason> get reasons => [
    if (category1 > 0) Reason.category1,
    if (category2 > mostCategory2) Reason.category2,
    if (color case final color? when !_goodColors.contains(color)) Reason.color,
    if (isOdorClean == false) Reason.odor,
    if (waterActivity case final water? when water >= 0.7) Reason.waterActivity,
  ];

  String get verdict => reasons.isEmpty ? 'Within the SCA limits' : 'Over the SCA limits';

  /// Why it is over the limits, and what else the lab should know.
  List<String> get notes => [
    for (final reason in reasons)
      switch (reason) {
        Reason.category1 =>
          '${plural(category1, 'full defect')} of category 1. Not one is allowed.',
        Reason.category2 =>
          '${plural(category2, 'full defect')} of category 2. '
              'At most $mostCategory2 are allowed.',
        Reason.color =>
          'The color is ${colors[color]?.toLowerCase()}. '
              'It has to be blue-green, bluish-green or green.',
        Reason.odor => 'The beans smell of something other than coffee.',
        Reason.waterActivity => 'The water activity has to be below 0.70.',
      },
    ?moistureProblem(moisture),
    if (remarks.isNotEmpty) remarks,
  ];

  /// The part of the sample on each screen, from 0 to 1.
  List<({String screen, double share})> get sieve {
    final total = grams.values.fold(0.0, (sum, grams) => sum + grams);
    return [
      if (total > 0)
        for (final screen in screens) (screen: screen, share: (grams[screen] ?? 0) / total),
    ];
  }

  /// The largest screen that keeps at least 95% of the beans. Null when they are too mixed.
  String? get evenScreen {
    var sum = 0.0;
    for (final (:screen, :share) in sieve) {
      sum += share;
      if (screen != 'below' && sum >= 0.95 - 1e-9) return screen;
    }
    return null;
  }

  String get size => evenScreen == null ? 'Mixed sizes' : 'Screen $evenScreen and larger';

  List<(String, String)> get facts => [
    if (moisture case final moisture?) ('Moisture', '${amount(moisture)}%'),
    if (waterActivity case final water?) ('Water activity', water.toStringAsFixed(2)),
    if (color case final color?) ('Color', colors[color] ?? color),
    if (isOdorClean case final isClean?)
      ('Smell', isClean ? 'Only green coffee' : 'Something else'),
    if (grams.isNotEmpty) ('Size', size),
  ];
}

enum Reason { category1, category2, color, odor, waterActivity }

/// The limits of the International Coffee Organization for export.
String? moistureProblem(double? moisture) => switch (moisture) {
  null => null,
  > 12.5 => 'Above 12.5% the beans are too wet for export, and mold can grow.',
  < 8 => 'Below 8% the beans are too dry for export.',
  _ => null,
};

/// A grading is never changed. A corrected one is a new one, and the newest counts.
final class Grading {
  const Grading({required this.id, required this.gradedAt, required this.green, this.gradedBy});

  Grading.fromJson(Json json)
    : id = json['id'] as String,
      gradedAt = DateTime.parse(json['gradedAt'] as String),
      gradedBy = json['gradedBy'] as String?,
      green = Green.fromJson(json['green'] as Json);

  final String id;
  final DateTime gradedAt;
  final String? gradedBy;
  final Green green;

  String get whoAndWhen => '${dateOf(gradedAt)}${gradedBy == null ? '' : ', by $gradedBy'}.';
}

/// The form exactly as it is typed. The keys are the ones of the defects and screens, and
/// the names of the other fields.
final class GreenDraft {
  GreenDraft([Map<String, String>? texts]) : texts = {...?texts};

  GreenDraft.of(Green green)
    : texts = {
        for (final MapEntry(:key, :value) in green.beans.entries) key: '$value',
        for (final MapEntry(:key, :value) in green.grams.entries) key: _short(value),
        if (green.moisture case final value?) 'moisture': _short(value),
        if (green.waterActivity case final value?) 'waterActivity': _short(value),
        'color': ?green.color,
        if (green.isOdorClean case final isClean?) 'odor': isClean ? 'clean' : 'strange',
        if (green.remarks.isNotEmpty) 'remarks': green.remarks,
      };

  static String _short(double value) =>
      value == value.roundToDouble() ? '${value.round()}' : '$value';

  final Map<String, String> texts;

  String operator [](String key) => texts[key] ?? '';
  void operator []=(String key, String value) =>
      value.isEmpty ? texts.remove(key) : texts[key] = value;

  /// Null when it is not a number. Nothing typed is zero.
  double? _number(String key) {
    final text = this[key].trim().replaceFirst(',', '.');
    final value = text.isEmpty ? 0.0 : double.tryParse(text);
    return value != null && value.isFinite && value >= 0 ? value : null;
  }

  double get grams => screens.fold(0, (sum, screen) => sum + (_number(screen) ?? 0));

  /// The defects while somebody counts. Something half typed counts as nothing.
  Green get soFar => Green(
    beans: {
      for (final defect in defects)
        if (int.tryParse(this[defect.id].trim()) case final beans? when beans > 0) defect.id: beans,
    },
    color: texts['color'],
    isOdorClean: _isOdorClean,
    waterActivity: this['waterActivity'].isEmpty ? null : _number('waterActivity'),
  );

  bool? get _isOdorClean => this['odor'].isEmpty ? null : this['odor'] == 'clean';

  /// What the server gets, or what is wrong in words.
  ({Green? green, String? problem}) check() {
    ({Green? green, String? problem}) wrong(String problem) => (green: null, problem: problem);
    for (final defect in defects) {
      final text = this[defect.id].trim();
      final beans = text.isEmpty ? 0 : int.tryParse(text);
      if (beans == null || beans < 0 || beans > 3000) {
        return wrong('Check the number for \u201c${defect.name}\u201d.');
      }
    }
    if (screens.any((screen) => _number(screen) == null)) {
      return wrong('Check the grams on the screens.');
    }
    if (grams > 0 && (grams - sampleGrams).abs() > 5) {
      return wrong(
        'The screens add up to ${amount(grams)} g. They have to come to about '
        '$sampleGrams g, or stay empty.',
      );
    }
    double? measured(String key) => this[key].trim().isEmpty ? null : _number(key) ?? double.nan;
    final moisture = measured('moisture');
    if (moisture != null && !(moisture <= 40)) {
      return wrong('Check the moisture. It has to be a number from 0 to 40.');
    }
    final water = measured('waterActivity');
    if (water != null && !(water <= 1)) {
      return wrong('Check the water activity. It has to be a number from 0 to 1.');
    }
    return (
      green: Green(
        beans: soFar.beans,
        grams: {
          for (final screen in screens)
            if (_number(screen) case final grams? when grams > 0) screen: grams,
        },
        moisture: moisture,
        waterActivity: water,
        color: texts['color'],
        isOdorClean: _isOdorClean,
        remarks: this['remarks'].trim(),
      ),
      problem: null,
    );
  }
}
