import 'dart:math';

import 'package:flutter/material.dart';

import '../core/cups.dart';
import '../core/tables.dart';

/// A real cup of coffee, seen from above. The same coffee always gets the same cup.
class Bowl extends StatelessWidget {
  const Bowl({super.key, required this.code, required this.size});

  final String code;
  final double size;

  @override
  Widget build(BuildContext context) {
    final (:photo, :turn) = cupOf(seedOfCode(code));
    return Container(
      width: size,
      height: size,
      decoration: const BoxDecoration(
        shape: BoxShape.circle,
        boxShadow: [BoxShadow(color: Color(0x59281408), blurRadius: 22, offset: Offset(0, 10))],
      ),
      child: Transform.rotate(
        angle: turn * pi / 180,
        child: Image.asset(
          'assets/cups/$photo.webp',
          cacheWidth: (size * MediaQuery.devicePixelRatioOf(context)).round().clamp(1, 480),
          excludeFromSemantics: true,
          filterQuality: FilterQuality.medium,
        ),
      ),
    );
  }
}
