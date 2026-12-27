import 'package:flutter/material.dart';

import '../core/roast.dart';
import '../theme.dart';

/// Whether the newest sample of a lot can go on a table.
class SampleCard extends StatelessWidget {
  const SampleCard(this.sample, {super.key});

  final SampleRoast sample;

  @override
  Widget build(BuildContext context) {
    final (:state, title: words, :text) = sample.judge(DateTime.now());
    final isBad = state == SampleState.bad;
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: isBad ? Palette.defect : Palette.espresso,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            words,
            style: title(28, color: state == SampleState.ready ? Palette.goldLight : Colors.white),
          ),
          const SizedBox(height: 6),
          Text(text, style: TextStyle(color: isBad ? Colors.white : Palette.onDark)),
        ],
      ),
    );
  }
}

/// Where the color of a roast is, beside the one that the SCA asks for.
class RoastColorScale extends StatelessWidget {
  const RoastColorScale(this.color, {super.key});

  final double color;

  static const _light = 95;
  static const _dark = 25;

  /// From -1 at the light end to 1 at the dark one.
  static double _placeOf(num color) =>
      ((_light - color) / (_light - _dark)).clamp(0, 1).toDouble() * 2 - 1;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text.rich(
        TextSpan(
          children: [
            const TextSpan(text: 'Color '),
            TextSpan(text: short(color), style: bold.copyWith(fontSize: 22)),
          ],
        ),
      ),
      const SizedBox(height: 12),
      ExcludeSemantics(
        child: SizedBox(
          height: 38,
          child: Stack(
            alignment: Alignment.center,
            children: [
              Container(
                height: 28,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(14),
                  gradient: const LinearGradient(
                    colors: [
                      Color(0xffcf9f66),
                      Color(0xff8f5b30),
                      Color(0xff4a2814),
                      Color(0xff20110a),
                    ],
                    stops: [0, 0.45, 0.75, 1],
                  ),
                ),
              ),
              Align(
                alignment: Alignment(_placeOf(roastColor), 0),
                child: Container(width: 2, height: 28, color: Colors.white),
              ),
              Align(
                alignment: Alignment(_placeOf(color), 0),
                child: Container(
                  width: 12,
                  height: 38,
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(7),
                    border: Border.all(color: Palette.espresso, width: 3),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
      const SizedBox(height: 8),
      if (isColorOff(color))
        const Text(
          'This is outside the SCA standard. The report will say so.',
          style: TextStyle(color: Palette.defect),
        ),
      const Text(
        'Agtron Gourmet, ground. The white line is the $roastColor of the SCA.',
        style: quiet,
      ),
    ],
  );
}
