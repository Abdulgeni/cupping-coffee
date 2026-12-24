import 'protocol.dart';
import 'sheet.dart';

/// The sheet does not fit the form: a wrong rating, cup count, mark or type.
final class InvalidSheetException implements Exception {
  const InvalidSheetException(this.message);

  final String message;

  @override
  String toString() => message;
}

sealed class Score {
  const Score();
}

final class CompleteScore extends Score {
  const CompleteScore({required this.total, required this.deductions});

  final double total;
  final double deductions;
}

final class IncompleteScore extends Score {
  const IncompleteScore(this.missing);

  final List<String> missing;
}

Never _fail(String message) => throw InvalidSheetException(message);

/// Rounds to the nearest step. Exact halves go up, as in the SCA-104 table.
double _roundTo(double value, double step) =>
    (value / step + 0.5).floorToDouble() * step;

Score scoreSheet(Protocol protocol, Sheet sheet) {
  if (sheet.protocolId != protocol.id ||
      sheet.protocolVersion != protocol.version) {
    _fail(
      'The sheet was made for ${sheet.protocolId} '
      'version ${sheet.protocolVersion}',
    );
  }
  if (sheet.cups.length != protocol.cups) {
    _fail('Expected ${protocol.cups} cups, got ${sheet.cups.length}');
  }

  final scales = protocol.sections.whereType<ScaleSection>().map((s) => s.id);
  final checks = protocol.sections.whereType<CupCheckSection>().map(
    (s) => s.id,
  );
  for (final key in sheet.ratings.keys) {
    if (!scales.contains(key)) _fail('Unknown section: $key');
  }
  for (final cup in sheet.cups) {
    if (cup.mark != 'same' && !protocol.marks.any((m) => m.id == cup.mark)) {
      _fail('Unknown cup mark: ${cup.mark}');
    }
    for (final check in cup.failed) {
      if (!checks.contains(check)) _fail('Unknown cup check: $check');
    }
  }

  final missing = <String>[];
  var points = 0.0;
  for (final section in protocol.sections) {
    switch (section) {
      case CupCheckSection(:final id, :final pointsPerCup):
        final passed = sheet.cups.where((c) => !c.failed.contains(id)).length;
        points += passed * pointsPerCup;
      case ScaleSection(:final id, :final label, :final min, :final max):
        final rating = sheet.ratings[id];
        if (rating == null) {
          missing.add(id);
          continue;
        }
        final steps = (rating - min) / section.step;
        if (rating < min || rating > max || steps != steps.floorToDouble()) {
          _fail('$label must be $min to $max in steps of ${section.step}');
        }
        points += rating;
    }
  }

  final defectType = sheet.defectType;
  var deductions = 0.0;
  var typed = false;
  for (final mark in protocol.marks) {
    final count = sheet.cups.where((c) => c.mark == mark.id).length;
    if (count == 0) continue;
    deductions += count * mark.deduct;
    final everyCup = count == protocol.cups;
    if (mark.also != null && !(mark.alsoUnlessEveryCup && everyCup)) {
      final other = protocol.marks.where((m) => m.id == mark.also).firstOrNull;
      deductions += count * (other?.deduct ?? 0);
    }
    if (mark.types case final types?) {
      typed = true;
      if (defectType == null) {
        missing.add('defectType');
      } else if (!types.contains(defectType)) {
        _fail('Unknown defect type: $defectType');
      }
    }
  }
  if (!typed && defectType != null) {
    _fail('A defect type needs a defective cup');
  }

  if (missing.isNotEmpty) return IncompleteScore(missing);
  final raw = points * protocol.weight + protocol.offset - deductions;
  return CompleteScore(
    total: _roundTo(raw, protocol.roundTo),
    deductions: deductions,
  );
}
