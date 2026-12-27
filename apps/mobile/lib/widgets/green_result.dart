import 'package:flutter/material.dart';

import '../core/green.dart';
import '../theme.dart';

/// The full defects of both categories, big enough to read while counting.
class GreenResult extends StatelessWidget {
  const GreenResult(this.green, {super.key, required this.words});

  final Green green;
  final String words;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Row(
      children: [
        Expanded(
          child: Text(words, style: title(24, color: Colors.white)),
        ),
        const SizedBox(width: 14),
        Count('Category 1', green.category1, isOver: green.category1 > 0),
        const SizedBox(width: 18),
        Count('Category 2', green.category2, isOver: green.category2 > mostCategory2),
      ],
    ),
  );
}

/// One number with its name, on a dark ground.
class Count extends StatelessWidget {
  const Count(this.name, this.full, {super.key, this.isOver = false});

  final String name;
  final int full;
  final bool isOver;

  @override
  Widget build(BuildContext context) => ConstrainedBox(
    constraints: const BoxConstraints(maxWidth: 92),
    child: FittedBox(
      fit: BoxFit.scaleDown,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(name, style: const TextStyle(fontSize: 14, color: Palette.onDark)),
          // The zero of the title letters looks like an empty circle.
          Text(
            '$full',
            style: bold.copyWith(
              fontSize: 36,
              height: 1.15,
              color: isOver ? Palette.goldLight : Colors.white,
            ),
          ),
        ],
      ),
    ),
  );
}

class DefectPicture extends StatelessWidget {
  const DefectPicture(this.id, {super.key, this.size = 58});

  final String id;
  final double size;

  @override
  Widget build(BuildContext context) =>
      Image.asset('assets/defects/$id.webp', width: size, height: size, excludeFromSemantics: true);
}
