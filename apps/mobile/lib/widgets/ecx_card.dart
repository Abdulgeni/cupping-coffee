import 'package:flutter/material.dart';

import '../core/ecx.dart';
import '../theme.dart';
import 'green_result.dart';

/// The grade and its two halves on one line, for the bottom of the form.
class EcxLine extends StatelessWidget {
  const EcxLine(this.sheet, {super.key});

  final EcxSheet sheet;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Row(
      children: [
        Expanded(
          child: Text(
            sheet.title,
            style: sheet.grade == null
                ? title(22, color: Colors.white)
                : title(30, color: Palette.goldLight),
          ),
        ),
        const SizedBox(width: 14),
        Count('Raw beans', sheet.raw),
        const SizedBox(width: 18),
        Count('Cup', sheet.cup),
      ],
    ),
  );
}

/// The grade, the points that make it, and how far the next grade is.
class EcxCard extends StatelessWidget {
  const EcxCard(this.sheet, {super.key});

  final EcxSheet sheet;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(20),
    decoration: BoxDecoration(color: Palette.espresso, borderRadius: BorderRadius.circular(12)),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          sheet.title,
          style: sheet.grade == null
              ? title(28, color: Colors.white)
              : title(46, color: Palette.goldLight),
        ),
        const SizedBox(height: 4),
        Text(sheet.about, style: const TextStyle(color: Palette.onDark)),
        const SizedBox(height: 16),
        Row(
          children: [
            Expanded(child: _Half('Raw beans', sheet.raw, 40)),
            const SizedBox(width: 16),
            Expanded(child: _Half('Cup', sheet.cup, 60)),
          ],
        ),
        const SizedBox(height: 18),
        ExcludeSemantics(child: _Ladder(sheet)),
      ],
    ),
  );
}

class _Half extends StatelessWidget {
  const _Half(this.name, this.points, this.most);

  final String name;
  final int points;
  final int most;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(name, style: const TextStyle(color: Palette.onDark)),
        FittedBox(
          fit: BoxFit.scaleDown,
          child: Text.rich(
            TextSpan(
              children: [
                TextSpan(
                  text: '$points',
                  style: bold.copyWith(fontSize: 36, height: 1.15, color: Colors.white),
                ),
                TextSpan(
                  text: ' of $most',
                  style: const TextStyle(color: Palette.onDark),
                ),
              ],
            ),
          ),
        ),
      ],
    ),
  );
}

/// From 0 to 100 points, with the place where each grade begins.
class _Ladder extends StatelessWidget {
  const _Ladder(this.sheet);

  final EcxSheet sheet;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      EcxBar(
        sheet.total / 100,
        ground: const Color(0x24ffffff),
        colors: const [Palette.goldDark, Palette.goldLight],
      ),
      const SizedBox(height: 8),
      Row(
        children: [
          for (final (index, (grade, from)) in ecxGrades.indexed.toList().reversed)
            Expanded(
              flex: (index == 0 ? 100 : ecxGrades[index - 1].$2) - from,
              child: Container(
                height: 30,
                margin: const EdgeInsets.symmetric(horizontal: 1),
                padding: const EdgeInsets.symmetric(horizontal: 2),
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: sheet.grade == grade ? Palette.goldLight : null,
                  borderRadius: BorderRadius.circular(4),
                ),
                child: FittedBox(
                  child: Text(
                    grade,
                    style: sheet.grade == grade
                        ? bold.copyWith(color: Palette.espresso)
                        : const TextStyle(color: Palette.onDark),
                  ),
                ),
              ),
            ),
        ],
      ),
    ],
  );
}

/// A bar that is filled from 0 to 1.
class EcxBar extends StatelessWidget {
  const EcxBar(
    this.share, {
    super.key,
    this.ground = Palette.line,
    this.colors = const [Palette.goldDark, Palette.goldDark],
  });

  final double share;
  final Color ground;
  final List<Color> colors;

  @override
  Widget build(BuildContext context) => Container(
    height: 10,
    alignment: Alignment.centerLeft,
    decoration: BoxDecoration(color: ground, borderRadius: BorderRadius.circular(5)),
    child: FractionallySizedBox(
      widthFactor: share.clamp(0, 1).toDouble(),
      child: Container(
        height: 10,
        decoration: BoxDecoration(
          gradient: LinearGradient(colors: colors),
          borderRadius: BorderRadius.circular(5),
        ),
      ),
    ),
  );
}
