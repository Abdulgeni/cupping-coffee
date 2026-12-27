import 'package:flutter/material.dart';

import '../core/description.dart';
import '../theme.dart';
import 'choices.dart';

const _light = Color(0xffebcf9f);

/// A question on the left and its answer on the right, on the dark ground of the rating.
class RatingLine extends StatelessWidget {
  const RatingLine(this.question, this.answer, {super.key});

  final String question;
  final String answer;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(12, 0, 12, 8),
    child: Wrap(
      alignment: WrapAlignment.spaceBetween,
      spacing: 12,
      children: [
        Text(question, style: bold.copyWith(color: Colors.white)),
        Semantics(
          liveRegion: true,
          child: Text(answer, style: const TextStyle(color: _light)),
        ),
      ],
    ),
  );
}

/// How strong one part is. Nothing is chosen until somebody touches the line.
class StrengthSlider extends StatelessWidget {
  const StrengthSlider({
    super.key,
    required this.part,
    required this.label,
    required this.description,
    required this.onChange,
  });

  final String part;
  final String label;
  final Description description;
  final void Function(Description description) onChange;

  @override
  Widget build(BuildContext context) {
    final value = description.strengths[part];
    final hasValue = value != null;
    void set(double strength) {
      if (strength.round() != value) onChange(description.rate(part, strength.round()));
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        RatingLine(
          'How strong is it?',
          hasValue ? '$value, ${levelOf(value).toLowerCase()}' : 'Touch the line',
        ),
        SliderTheme(
          data: SliderThemeData(
            trackHeight: 14,
            trackShape: const RoundedRectSliderTrackShape(),
            activeTrackColor: hasValue ? Palette.gold : Palette.bark,
            inactiveTrackColor: Palette.bark,
            activeTickMarkColor: Colors.transparent,
            inactiveTickMarkColor: Colors.transparent,
            thumbColor: hasValue ? Colors.white : Colors.transparent,
            thumbShape: RoundSliderThumbShape(
              enabledThumbRadius: hasValue ? 17 : 0.1,
              elevation: hasValue ? 3 : 0,
              pressedElevation: hasValue ? 5 : 0,
            ),
            overlayColor: const Color(0x33f0c883),
            overlayShape: const RoundSliderOverlayShape(overlayRadius: 26),
            showValueIndicator: ShowValueIndicator.never,
          ),
          child: Slider(
            max: maxStrength.toDouble(),
            divisions: maxStrength,
            value: (value ?? 0).toDouble(),
            semanticFormatterCallback: (strength) => hasValue
                ? '$label, ${strength.round()}, ${levelOf(strength)}'
                : '$label, strength not rated',
            onChanged: set,
            // A touch on 0 changes nothing, but it is an answer too.
            onChangeEnd: set,
          ),
        ),
        ExcludeSemantics(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: Row(
              children: [
                for (final word in ['Low', 'Medium', 'High'])
                  Expanded(
                    child: Text(
                      word,
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontSize: 14, color: _light),
                    ),
                  ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 24),
      ],
    );
  }
}

/// The main tastes stand with the flavor, and the feeling with the mouthfeel.
class DescribingWords extends StatelessWidget {
  const DescribingWords({
    super.key,
    required this.part,
    required this.description,
    required this.onChange,
  });

  final String part;
  final Description description;
  final void Function(Description description) onChange;

  @override
  Widget build(BuildContext context) => switch (part) {
    'flavor' || 'aftertaste' => _words(
      'Main tastes of flavor and aftertaste',
      tasteNames,
      description.tastes,
      (id) => onChange(description.toggleTaste(id)),
    ),
    'mouthfeel' => _words(
      'How does it feel?',
      feelNames,
      description.feels,
      (id) => onChange(description.toggleFeel(id)),
    ),
    _ => const SizedBox(),
  };

  Widget _words(
    String question,
    Map<String, String> names,
    List<String> chosen,
    void Function(String id) onTap,
  ) => Padding(
    padding: const EdgeInsets.only(top: 22),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        RatingLine(question, 'Up to $maxChosen'),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final MapEntry(key: id, value: name) in names.entries)
                Choice(
                  isChosen: chosen.contains(id),
                  onTap: chosen.length == maxChosen && !chosen.contains(id)
                      ? null
                      : () => onTap(id),
                  color: chosen.contains(id) ? Palette.chosen : Palette.bark,
                  radius: 24,
                  padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
                  child: Text(
                    name,
                    style: chosen.contains(id)
                        ? bold.copyWith(color: Palette.espresso)
                        : TextStyle(
                            color: chosen.length == maxChosen
                                ? const Color(0xffa58c78)
                                : Colors.white,
                          ),
                  ),
                ),
            ],
          ),
        ),
      ],
    ),
  );
}
