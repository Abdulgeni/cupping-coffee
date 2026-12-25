import 'package:flutter/material.dart';

import '../theme.dart';

/// The steam-shaped A over a cupping bowl.
class Logo extends StatelessWidget {
  const Logo({super.key, required this.size});

  final double size;

  @override
  Widget build(BuildContext context) =>
      CustomPaint(size: Size.square(size), painter: _LogoPainter());
}

class _LogoPainter extends CustomPainter {
  static final _steam = Path()
    ..moveTo(52, 2)
    ..cubicTo(50, 24, 40, 46, 17, 62)
    ..cubicTo(31, 60, 51, 42, 52, 2)
    ..moveTo(52, 2)
    ..cubicTo(48, 30, 58, 52, 85, 62)
    ..cubicTo(64, 60, 41, 38, 52, 2)
    ..moveTo(33, 47)
    ..cubicTo(42, 40, 53, 52, 65, 45)
    ..cubicTo(57, 57, 45, 46, 33, 47);
  static final _bowl = Path()
    ..fillType = PathFillType.evenOdd
    ..moveTo(6, 67)
    ..lineTo(94, 67)
    ..cubicTo(92, 84, 78, 95, 63, 97)
    ..lineTo(37, 97)
    ..cubicTo(22, 95, 8, 84, 6, 67)
    ..moveTo(13, 71)
    ..cubicTo(16, 82, 25, 90, 37, 93)
    ..cubicTo(27, 87, 21, 79, 19, 71);
  static final _gold = Paint()
    ..shader = const LinearGradient(
      begin: Alignment.topLeft,
      end: Alignment.bottomRight,
      colors: [Color(0xfff8e2b4), Color(0xffdda95e), Color(0xffa8692a)],
    ).createShader(const Rect.fromLTWH(0, 0, 100, 100));

  @override
  void paint(Canvas canvas, Size size) {
    canvas
      ..scale(size.width / 100)
      ..drawPath(_steam, _gold)
      ..drawPath(_bowl, _gold);
  }

  @override
  bool shouldRepaint(_LogoPainter old) => false;
}

class Brand extends StatelessWidget {
  const Brand({super.key});

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      const Logo(size: 36),
      const SizedBox(width: 8),
      Text('Addis Exporter', style: title(19, color: Colors.white)),
    ],
  );
}
