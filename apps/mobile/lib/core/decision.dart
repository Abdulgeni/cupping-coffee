import 'package:cupping_protocols/cupping_protocols.dart' show Json;

import 'ecx.dart';
import 'green.dart';
import 'lot.dart';
import 'words.dart';

/// What the lab decided about a lot, and what it knew at that moment. The website has the same
/// rules in `packages/contracts/src/decision.ts`, and its `test/decision.json` checks both.

const verdicts = {
  'approved': (name: 'Approved', action: 'Approve it'),
  'hold': (name: 'On hold', action: 'Put it on hold'),
  'rejected': (name: 'Rejected', action: 'Reject it'),
};
String verdictName(String verdict) => verdicts[verdict]?.name ?? verdict;

const factNames = {'score': 'Blind score', 'ecx': 'ECX grade', 'green': 'Green beans'};

/// The ids of the newest things that somebody saw before deciding.
typedef Basis = ({String? score, String? ecx, String? green});

Basis basisFrom(Json json) =>
    (score: json['score'] as String?, ecx: json['ecx'] as String?, green: json['green'] as String?);
Json basisToJson(Basis basis) => {'score': basis.score, 'ecx': basis.ecx, 'green': basis.green};

/// What is newer than a decision.
List<String> newerThan(Basis basis, Basis now) => [
  if (basis.score != now.score) 'score',
  if (basis.ecx != now.ecx) 'ecx',
  if (basis.green != now.green) 'green',
];

typedef FactCell = ({String fact, String value, String note, bool isBad, bool isKnown});

/// A copy of the facts, so an old decision still shows what it was based on.
final class Facts {
  const Facts({this.score, this.ecx, this.isGreenWithin});

  Facts.fromJson(Json json)
    : score = switch (json['score']) {
        final Json score => (
          average: (score['average'] as num).toDouble(),
          cuppers: score['cuppers'] as int,
          form: score['form'] as String,
        ),
        _ => null,
      },
      ecx = switch (json['ecx']) {
        final Json ecx => (grade: ecx['grade'] as String, total: ecx['total'] as int),
        _ => null,
      },
      isGreenWithin = (json['green'] as Json?)?['isWithin'] as bool?;

  final ({double average, int cuppers, String form})? score;

  /// Null when there is no sheet, or when it is not complete.
  final ({String grade, int total})? ecx;
  final bool? isGreenWithin;

  Json toJson() => {
    'score': switch (score) {
      final score? => {'average': score.average, 'cuppers': score.cuppers, 'form': score.form},
      null => null,
    },
    'ecx': switch (ecx) {
      final ecx? => {'grade': ecx.grade, 'total': ecx.total},
      null => null,
    },
    'green': isGreenWithin == null ? null : {'isWithin': isGreenWithin},
  };

  /// The facts in words, one below the other.
  List<FactCell> get cells => [
    (
      fact: 'score',
      value: score?.average.toStringAsFixed(2) ?? 'None yet',
      note: score == null
          ? 'Nobody cupped it blind'
          : '${plural(score!.cuppers, 'blind cupper')}, ${score!.form}',
      isBad: false,
      isKnown: score != null,
    ),
    (
      fact: 'ecx',
      value: ecx == null ? 'None yet' : gradeName(ecx!.grade),
      note: ecx == null ? 'No complete sheet' : '${ecx!.total} of 100 points, calculated',
      isBad: ecx?.grade == 'UG',
      isKnown: ecx != null,
    ),
    (
      fact: 'green',
      value: switch (isGreenWithin) {
        null => 'None yet',
        true => 'Within',
        false => 'Over',
      },
      note: isGreenWithin == null ? 'Nobody graded them' : 'The limits of the SCA',
      isBad: isGreenWithin == false,
      isKnown: isGreenWithin != null,
    ),
  ];

  /// The same facts in one line.
  String get inWords {
    final parts = [
      score == null ? 'no blind score' : 'blind score ${score!.average.toStringAsFixed(2)}',
      ecx == null ? 'no ECX grade' : 'ECX ${gradeName(ecx!.grade).toLowerCase()}',
      switch (isGreenWithin) {
        null => 'no green grading',
        true => 'green beans within the limits',
        false => 'green beans over the limits',
      },
    ].join(', ');
    return '${parts[0].toUpperCase()}${parts.substring(1)}.';
  }
}

/// Everything newest first.
({Basis basis, Facts facts}) weigh({
  required List<Grading> gradings,
  required List<EcxGrading> ecx,
  required List<LotCupping> cuppings,
}) {
  final green = gradings.firstOrNull;
  final sheet = ecx.firstOrNull;
  final scored = cuppings.where((cupping) => cupping.average != null).firstOrNull;
  return (
    basis: (score: scored?.coffeeId, ecx: sheet?.id, green: green?.id),
    facts: Facts(
      score: scored == null
          ? null
          : (average: scored.average!, cuppers: scored.cuppers, form: scored.form),
      ecx: switch (sheet?.sheet.grade) {
        final grade? => (grade: grade, total: sheet!.sheet.total),
        null => null,
      },
      isGreenWithin: green?.green.reasons.isEmpty,
    ),
  );
}

/// What somebody chose, before the server puts a name on it.
typedef Choosing = ({String verdict, String reason, Basis basis, Facts facts});

/// A decision is never changed. A new one takes its place, and the old one stays.
final class Decision {
  const Decision({
    required this.id,
    required this.decidedAt,
    required this.verdict,
    required this.reason,
    required this.basis,
    required this.facts,
    this.decidedBy,
  });

  Decision.fromJson(Json json)
    : id = json['id'] as String,
      decidedAt = DateTime.parse(json['decidedAt'] as String),
      decidedBy = json['decidedBy'] as String?,
      verdict = json['verdict'] as String,
      reason = json['reason'] as String,
      basis = basisFrom(json['basis'] as Json),
      facts = Facts.fromJson(json['facts'] as Json);

  final String id;
  final DateTime decidedAt;
  final String? decidedBy;
  final String verdict;
  final String reason;
  final Basis basis;
  final Facts facts;

  String get whoAndWhen => '${dateOf(decidedAt)}${decidedBy == null ? '' : ', by $decidedBy'}.';
}
