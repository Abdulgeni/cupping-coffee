import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../core/description.dart';
import '../core/words.dart';
import '../theme.dart';

/// How strong a coffee is in each part. A big shape is a strong coffee, not a better one.
class TasteShape extends StatelessWidget {
  const TasteShape(this.described, {super.key});

  final Described described;

  @override
  Widget build(BuildContext context) {
    final words = described.inWords;
    final spoken = [
      for (final MapEntry(key: id, value: name) in strengthNames.entries)
        if (described.strengths[id] case final strength?)
          '$name ${strength.toStringAsFixed(1)}, ${levelOf(strength).toLowerCase()}',
    ].join('. ');
    return Container(
      margin: const EdgeInsets.only(top: 16),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: Palette.espresso, borderRadius: BorderRadius.circular(12)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('How strong it is', style: title(24, color: Colors.white)),
          const SizedBox(height: 4),
          Text(
            'From 0 to $maxStrength, the average of ${plural(described.cuppers, 'blind cupper')}. '
            'Strong is not better.',
            style: const TextStyle(color: Palette.onDark),
          ),
          const SizedBox(height: 14),
          Semantics(
            label: spoken,
            child: AspectRatio(
              aspectRatio: 1.25,
              child: CustomPaint(painter: _Shape(described.strengths)),
            ),
          ),
          if (words.isNotEmpty)
            Text(
              words,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 17, color: Colors.white),
            ),
        ],
      ),
    );
  }
}

class _Shape extends CustomPainter {
  const _Shape(this.strengths);

  final Map<String, double> strengths;

  @override
  void paint(Canvas canvas, Size size) {
    final middle = Offset(size.width / 2, size.height * 0.52);
    final radius = math.min(size.width * 0.29, size.height * 0.37);
    final ids = strengthNames.keys.toList();
    Offset corner(int index, double strength, [double more = 0]) {
      final angle = index / ids.length * 2 * math.pi - math.pi / 2;
      return middle +
          Offset(math.cos(angle), math.sin(angle)) * (strength / maxStrength * radius + more);
    }

    Path shapeOf(double Function(String id) strengthOf) =>
        Path()..addPolygon([for (final (i, id) in ids.indexed) corner(i, strengthOf(id))], true);

    final thin = Paint()
      ..color = const Color(0x33ffffff)
      ..style = PaintingStyle.stroke;
    for (final ring in [5.0, 10.0, 15.0]) {
      canvas.drawPath(shapeOf((_) => ring), thin);
    }
    for (final (i, id) in ids.indexed) {
      canvas.drawLine(middle, corner(i, maxStrength.toDouble()), thin);
      final strength = strengths[id];
      final word = TextPainter(
        text: TextSpan(
          children: [
            TextSpan(text: strengthNames[id]),
            TextSpan(
              text: '\n${strength?.toStringAsFixed(1) ?? '\u2013'}',
              style: const TextStyle(fontWeight: FontWeight.w600, color: Colors.white),
            ),
          ],
          style: const TextStyle(
            fontFamily: 'InstrumentSans',
            fontSize: 13,
            height: 1.25,
            color: Palette.onDark,
          ),
        ),
        textAlign: TextAlign.center,
        textDirection: TextDirection.ltr,
      )..layout();
      final end = corner(i, maxStrength.toDouble(), 10);
      final side = (end.dx - middle.dx).abs() < 4 ? -0.5 : (end.dx > middle.dx ? 0.0 : -1.0);
      final above = end.dy < middle.dy - radius * 0.9 ? -1.0 : -0.5;
      word.paint(canvas, end + Offset(word.width * side, word.height * above));
      word.dispose();
    }
    final shape = shapeOf((id) => strengths[id] ?? 0);
    canvas
      ..drawPath(shape, Paint()..color = const Color(0x6bf0c883))
      ..drawPath(
        shape,
        Paint()
          ..color = Palette.goldLight
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2
          ..strokeJoin = StrokeJoin.round,
      );
  }

  @override
  bool shouldRepaint(_Shape old) => old.strengths != strengths;
}
