import 'package:cupping_protocols/cupping_protocols.dart';

import 'description.dart';

/// The rules for filling in a sheet. The same as on the website.

Sheet emptySheet(Protocol protocol) => Sheet(
  protocolId: protocol.id,
  protocolVersion: protocol.version,
  ratings: const {},
  cups: List.filled(protocol.cups, const Cup()),
);

/// The first part that is still open, or the last one.
String firstOpen(Protocol protocol, Sheet sheet, [Description? description]) {
  final strengths = description?.missing ?? const [];
  return (protocol.scales
              .where((s) => !sheet.ratings.containsKey(s.id) || strengths.contains(s.id))
              .firstOrNull ??
          protocol.scales.last)
      .id;
}

extension Editing on Sheet {
  Sheet _with({Map<String, double>? ratings, List<Cup>? cups, String? defectType}) => Sheet(
    protocolId: protocolId,
    protocolVersion: protocolVersion,
    ratings: ratings ?? this.ratings,
    cups: cups ?? this.cups,
    defectType: defectType,
  );

  Sheet rate(String section, double value) =>
      _with(ratings: {...ratings, section: value}, defectType: defectType);

  /// Same, then each mark of the form, then same again.
  Sheet nextMark(Protocol protocol, int cup) {
    final order = ['same', for (final mark in protocol.marks) mark.id];
    final next = [
      for (final (i, c) in cups.indexed)
        i == cup
            ? Cup(mark: order[(order.indexOf(c.mark) + 1) % order.length], failed: c.failed)
            : c,
    ];
    final isTyped = protocol.marks.any((m) => m.types != null && next.any((c) => c.mark == m.id));
    return _with(cups: next, defectType: isTyped ? defectType : null);
  }

  Sheet toggleCheck(int cup, String section) => _with(
    cups: [
      for (final (i, c) in cups.indexed)
        i != cup
            ? c
            : Cup(
                mark: c.mark,
                failed: c.failed.contains(section)
                    ? [
                        for (final id in c.failed)
                          if (id != section) id,
                      ]
                    : [...c.failed, section],
              ),
    ],
    defectType: defectType,
  );

  Sheet withDefectType(String type) => _with(defectType: type);
}
