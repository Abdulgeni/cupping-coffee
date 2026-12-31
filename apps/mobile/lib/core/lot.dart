import 'package:cupping_protocols/cupping_protocols.dart' show Json;

import 'decision.dart';
import 'ecx.dart';
import 'green.dart';
import 'roast.dart';
import 'words.dart';
import 'tables.dart';

double? _decimal(Object? value) => (value as num?)?.toDouble();
List<String> _noteIds(Object? notes) => [
  for (final note in (notes! as List<dynamic>).cast<Json>()) note['id'] as String,
];

/// Green coffee in the store. An empty text or null means that nobody knows it yet.
final class Lot {
  Lot.fromJson(this.json)
    : id = json['id'] as String,
      name = json['name'] as String,
      region = json['region'] as String,
      place = json['place'] as String,
      station = json['station'] as String,
      process = json['process'] as String,
      variety = json['variety'] as String,
      altitudeFrom = json['altitudeFrom'] as int?,
      altitudeTo = json['altitudeTo'] as int?,
      harvest = json['harvest'] as int?,
      grade = json['grade'] as String?,
      bags = json['bags'] as int?,
      bagKg = (json['bagKg'] as num).toDouble(),
      moisture = _decimal(json['moisture']),
      reference = json['reference'] as String,
      remarks = json['remarks'] as String,
      isAway = json['isAway'] as bool;

  /// What the server sent. The form for changing a lot starts from it.
  final Json json;
  final String id;
  final String name;
  final String region;
  final String place;
  final String station;
  final String process;
  final String variety;
  final int? altitudeFrom;
  final int? altitudeTo;
  final int? harvest;
  final String? grade;
  final int? bags;
  final double bagKg;
  final double? moisture;
  final String reference;
  final String remarks;
  final bool isAway;

  /// The same cup as on the website. Ids start alike, and only their ends differ.
  String get bowlCode {
    final hex = id.length < 6 ? id : id.substring(id.length - 6);
    return '${int.tryParse(hex, radix: 16) ?? 1}';
  }

  /// The few words that tell one lot from another.
  String get about => [
    processes[process] ?? process,
    if (region.isNotEmpty) region else place,
    if (harvest case final year?) harvestName(year),
    if (grade case final grade?) gradeName(grade),
  ].where((part) => part.isNotEmpty).join(', ');

  String get stock => switch (bags) {
    null => '',
    final bags => '${amount(bags)} bags, ${amount(bags * bagKg)} kg',
  };

  /// Everything that is known about it, in the same order as on the website.
  List<(String, String)> get facts => [
    ('Station or farm', station),
    ('Region', region),
    ('Woreda and kebele', place),
    ('Altitude', altitudeFrom == null ? '' : altitudeName(altitudeFrom!, altitudeTo)),
    ('Variety', variety),
    ('Process', processes[process] ?? process),
    ('Harvest', harvest == null ? '' : harvestName(harvest!)),
    ('Grade', grade == null ? '' : gradeName(grade!)),
    ('In the store', stock),
    ('Moisture', moisture == null ? '' : '${amount(moisture!)}%'),
    ('Lot number', reference),
    ('Remarks', remarks),
  ].where((fact) => fact.$2.isNotEmpty).toList();

  bool matches(String words) {
    final find = words.trim().toLowerCase();
    return [
      name,
      region,
      place,
      station,
      reference,
    ].any((text) => text.toLowerCase().contains(find));
  }
}

/// A lot in the list, with its latest score.
final class LotSummary {
  LotSummary.fromJson(Json json)
    : lot = Lot.fromJson(json),
      cuppings = json['cuppings'] as int,
      average = _decimal((json['latest'] as Json?)?['average']),
      isGreenWithin = (json['green'] as Json?)?['isWithin'] as bool?,
      ecxGrade = (json['ecx'] as Json?)?['grade'] as String?,
      verdict = json['verdict'] as String?,
      roast = json['roast'] == null ? null : SampleRoast.fromJson(json['roast'] as Json),
      notes = json['latest'] == null ? const [] : _noteIds((json['latest'] as Json)['notes']);

  /// A lot that nobody has cupped.
  LotSummary.fresh(this.lot)
    : cuppings = 0,
      average = null,
      isGreenWithin = null,
      ecxGrade = null,
      verdict = null,
      roast = null,
      notes = const [];

  final Lot lot;
  final int cuppings;
  final double? average;

  /// Whether the green beans are within the limits. Null when nobody graded them.
  final bool? isGreenWithin;

  /// The calculated one. Null until the newest sheet is complete.
  final String? ecxGrade;

  /// The newest decision. Null when nobody decided.
  final String? verdict;

  /// The newest one.
  final SampleRoast? roast;
  final List<String> notes;
}

final class LotPage {
  LotPage.fromJson(Json json)
    : items = [
        for (final item in (json['items'] as List<dynamic>).cast<Json>()) LotSummary.fromJson(item),
      ],
      hasMore = json['nextCursor'] != null;

  final List<LotSummary> items;
  final bool hasMore;
}

/// One table that a lot was on. Only tables that are revealed are here.
final class LotCupping {
  LotCupping.fromJson(Json json)
    : coffeeId = json['coffeeId'] as String,
      sessionId = json['sessionId'] as String?,
      sessionName = json['sessionName'] as String,
      revealedAt = DateTime.parse(json['revealedAt'] as String),
      kind = TableKind.of(json['kind']),
      form = (json['form'] as Json)['name'] as String,
      average = _decimal(json['average']),
      cuppers = json['cuppers'] as int,
      notes = _noteIds(json['notes']);

  final String coffeeId;

  /// Null when this person was not part of the session.
  final String? sessionId;
  final String sessionName;
  final DateTime revealedAt;
  final TableKind kind;
  final String form;
  final double? average;
  final int cuppers;
  final List<String> notes;
}

final class LotDetail {
  LotDetail.fromJson(Json json)
    : lot = Lot.fromJson(json),
      cuppings = [
        for (final cupping in (json['cuppings'] as List<dynamic>).cast<Json>())
          LotCupping.fromJson(cupping),
      ],
      // A copy on the phone from before the gradings has none.
      gradings = [
        for (final grading in (json['gradings'] as List<dynamic>? ?? const []).cast<Json>())
          Grading.fromJson(grading),
      ],
      decisions = [
        for (final decision in (json['decisions'] as List<dynamic>? ?? const []).cast<Json>())
          Decision.fromJson(decision),
      ],
      ecx = [
        for (final grading in (json['ecx'] as List<dynamic>? ?? const []).cast<Json>())
          EcxGrading.fromJson(grading),
      ],
      roasts = [
        for (final roast in (json['roasts'] as List<dynamic>? ?? const []).cast<Json>())
          SampleRoast.fromJson(roast),
      ];

  final Lot lot;

  /// Newest first.
  final List<LotCupping> cuppings;

  /// Newest first. The first one counts.
  final List<Grading> gradings;

  /// Newest first. The first one counts.
  final List<Decision> decisions;

  /// The ECX sheets, newest first. The first one counts.
  final List<EcxGrading> ecx;

  /// Newest first.
  final List<SampleRoast> roasts;
}

/// The words in the form, exactly as they were typed.
final class LotDraft {
  LotDraft(this.texts);

  /// An empty form. The harvest and the size of a bag are nearly always these.
  LotDraft.fresh(DateTime now)
    : texts = {'process': 'washed', 'harvest': '${harvestOf(now)}', 'bagKg': '60'};

  LotDraft.of(Lot lot)
    : texts = {
        for (final key in [..._texts.keys, ..._numbers])
          if (lot.json[key] case final value? when value != '')
            key: value is double && value == value.roundToDouble() ? '${value.round()}' : '$value',
      };

  static const _texts = {
    'name': 80,
    'region': 80,
    'place': 80,
    'station': 80,
    'process': 20,
    'variety': 80,
    'grade': 2,
    'reference': 40,
    'remarks': 500,
  };
  static const _numbers = ['altitudeFrom', 'altitudeTo', 'harvest', 'bags', 'bagKg', 'moisture'];

  final Map<String, String> texts;

  static int longest(String key) => _texts[key] ?? 10;

  String operator [](String key) => texts[key] ?? '';
  void operator []=(String key, String value) => texts[key] = value;

  /// What the server gets, or what is wrong in words.
  ({Json? fields, String? problem}) check() {
    ({Json? fields, String? problem}) wrong(String problem) => (fields: null, problem: problem);
    if (this['name'].trim().isEmpty) return wrong('Give the lot a name.');

    final numbers = <String, num?>{};
    for (final (key, name, low, high, isWhole) in const [
      ('altitudeFrom', 'altitude', 0, 5000, true),
      ('altitudeTo', 'altitude', 0, 5000, true),
      ('harvest', 'harvest', 2000, 2100, true),
      ('bags', 'number of bags', 0, 100000, true),
      ('bagKg', 'kilos in one bag', 1, 1000, false),
      ('moisture', 'moisture', 0, 100, false),
    ]) {
      final text = this[key].trim().replaceAll(',', '.');
      if (text.isEmpty) {
        numbers[key] = null;
        continue;
      }
      final value = isWhole ? int.tryParse(text) : num.tryParse(text);
      if (value == null || !value.isFinite || value < low || value > high) {
        final kind = isWhole ? 'a whole number' : 'a number';
        return wrong('Check the $name. It has to be $kind from $low to $high.');
      }
      numbers[key] = value;
    }
    if (numbers['bagKg'] == null) return wrong('Fill in the kilos in one bag.');
    final (from, to) = (numbers['altitudeFrom'], numbers['altitudeTo']);
    if (to != null && (from == null || from > to)) {
      return wrong('Put the lower altitude first, and the higher one second.');
    }
    return (
      fields: {
        for (final key in _texts.keys) key: this[key].trim(),
        'grade': this['grade'].isEmpty ? null : this['grade'],
        ...numbers,
      },
      problem: null,
    );
  }
}
