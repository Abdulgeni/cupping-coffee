import 'package:cupping_protocols/cupping_protocols.dart';
import 'package:flutter/material.dart';

import '../core/description.dart';
import '../core/sheet_state.dart';
import '../core/words.dart';
import '../theme.dart';
import 'choices.dart';
import 'strength.dart';

/// The ratings and the cups of one form, whatever the form is.
class SheetEditor extends StatelessWidget {
  const SheetEditor({
    super.key,
    required this.protocol,
    required this.sheet,
    required this.active,
    required this.onSelect,
    required this.onRate,
    required this.onChange,
    this.description,
    this.onDescribe,
  });

  final Protocol protocol;
  final Sheet sheet;

  /// Null at a table where the coffees are not described.
  final Description? description;
  final void Function(Description description)? onDescribe;

  /// The rating that is open.
  final String active;
  final void Function(String section) onSelect;
  final void Function(String section, double value, {required bool advance}) onRate;
  final void Function(Sheet sheet) onChange;

  @override
  Widget build(BuildContext context) {
    final scales = protocol.scales;
    final section = scales.firstWhere((s) => s.id == active, orElse: () => scales.first);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: gap),
          child: _Tiles(
            scales: scales,
            sheet: sheet,
            description: description,
            active: section.id,
            onSelect: onSelect,
          ),
        ),
        const SizedBox(height: 16),
        _Rating(
          section: section,
          value: sheet.ratings[section.id],
          words: protocol.ratingWords,
          description: strengthNames.containsKey(section.id) ? description : null,
          onDescribe: onDescribe ?? (_) {},
          onRate: onRate,
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(gap, 32, gap, 40),
          child: _Cups(protocol: protocol, sheet: sheet, onChange: onChange),
        ),
      ],
    );
  }
}

/// A single line that gets smaller before it is ever cut off.
class _Fitted extends StatelessWidget {
  const _Fitted(this.text, this.style);

  final String text;
  final TextStyle style;

  @override
  Widget build(BuildContext context) => FittedBox(
    fit: BoxFit.scaleDown,
    child: Text(text, style: style, maxLines: 1),
  );
}

/// Equal parts next to each other.
class _Parts extends StatelessWidget {
  const _Parts(this.children, {this.space = 4});

  final List<Widget> children;
  final double space;

  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      for (final (i, child) in children.indexed) ...[
        if (i > 0) SizedBox(width: space),
        Expanded(child: child),
      ],
    ],
  );
}

class _Tiles extends StatelessWidget {
  const _Tiles({
    required this.scales,
    required this.sheet,
    required this.description,
    required this.active,
    required this.onSelect,
  });

  final Description? description;
  static const _across = 4;
  final List<ScaleSection> scales;
  final Sheet sheet;
  final String active;
  final void Function(String section) onSelect;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      for (var start = 0; start < scales.length; start += _across)
        Padding(
          padding: const EdgeInsets.only(bottom: 6),
          child: _Parts(space: 6, [
            for (var i = start; i < start + _across; i++)
              i < scales.length ? _tile(scales[i]) : const SizedBox(),
          ]),
        ),
    ],
  );

  Widget _tile(ScaleSection section) {
    final value = sheet.ratings[section.id];
    final isChosen = section.id == active;
    final shown = value == null ? '\u2013' : showRating(value, section);
    final isDescribed = description != null && strengthNames.containsKey(section.id);
    final strength = description?.strengths[section.id];
    return Choice(
      isChosen: isChosen,
      onTap: () => onSelect(section.id),
      color: isChosen ? Colors.white : Palette.crema,
      border: BorderSide(color: isChosen ? Palette.goldDark : Colors.transparent, width: 2),
      label: [
        section.label,
        value == null ? 'not rated' : shown,
        if (isDescribed) strength == null ? 'strength not rated' : 'strength $strength',
      ].join(', '),
      minHeight: 76,
      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 8),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          _Fitted(
            section.label.replaceFirst('/', '/\n'),
            const TextStyle(fontSize: 13, height: 1.15, color: Palette.muted),
          ),
          _Fitted(shown, bold.copyWith(fontSize: 24, height: 1.2)),
          if (isDescribed) _StrengthBar((strength ?? 0) / maxStrength),
        ],
      ),
    );
  }
}

/// How strong a part is, below its number.
class _StrengthBar extends StatelessWidget {
  const _StrengthBar(this.share);

  final double share;

  @override
  Widget build(BuildContext context) => Container(
    height: 5,
    margin: const EdgeInsets.fromLTRB(8, 3, 8, 0),
    alignment: Alignment.centerLeft,
    decoration: BoxDecoration(
      color: const Color(0xffdccdb8),
      borderRadius: BorderRadius.circular(3),
    ),
    child: FractionallySizedBox(
      widthFactor: share,
      child: Container(
        decoration: BoxDecoration(color: Palette.goldDark, borderRadius: BorderRadius.circular(3)),
      ),
    ),
  );
}

class _Rating extends StatelessWidget {
  const _Rating({
    required this.section,
    required this.value,
    required this.words,
    required this.description,
    required this.onDescribe,
    required this.onRate,
  });

  /// Null when the strength of this part is not asked.
  final Description? description;
  final void Function(Description description) onDescribe;

  final ScaleSection section;
  final double? value;
  final List<String>? words;
  final void Function(String section, double value, {required bool advance}) onRate;

  static List<double> _range(double from, double to, double step) => [
    for (var i = 0; i <= ((to - from) / step).round(); i++) from + i * step,
  ];

  @override
  Widget build(BuildContext context) {
    final value = this.value;
    final hasQuarters = section.step < 1;
    final whole = value?.floorToDouble();
    final steps = _range(section.min, section.max, hasQuarters ? 1 : section.step);
    final place = value == null ? -1 : steps.indexOf(value);
    final word = value == null
        ? 'How good is it?'
        : place >= 0 && words != null
        ? words![place]
        : '';
    return Container(
      color: Palette.roast,
      padding: const EdgeInsets.fromLTRB(8, 18, 8, 18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 0, 12, 14),
            child: Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.end,
              spacing: 12,
              runSpacing: 4,
              children: [
                Text(section.label, style: title(30, color: Colors.white)),
                if (description == null)
                  Semantics(
                    liveRegion: true,
                    child: Text(word, style: const TextStyle(color: Color(0xffebcf9f))),
                  ),
              ],
            ),
          ),
          if (description case final description?) ...[
            StrengthSlider(
              key: ValueKey(section.id),
              part: section.id,
              label: section.label,
              description: description,
              onChange: onDescribe,
            ),
            RatingLine('How good is it?', value == null ? '' : word),
          ],
          _Parts([
            for (final (i, step) in steps.indexed)
              _step(
                step.toStringAsFixed(0),
                isChosen: (hasQuarters ? whole : value) == step,
                label: words == null ? null : '${step.toStringAsFixed(0)}, ${words![i]}',
                height: 72,
                onTap: () => onRate(section.id, step, advance: !hasQuarters),
              ),
          ]),
          if (hasQuarters) ...[
            const SizedBox(height: 4),
            _Parts([
              for (final part in _range(0, 1 - section.step, section.step))
                _step(
                  part.toStringAsFixed(2).substring(1),
                  isChosen: whole != null && value == whole + part,
                  height: 56,
                  onTap: whole == null || whole + part > section.max
                      ? null
                      : () => onRate(section.id, whole + part, advance: true),
                ),
            ]),
          ],
          if (description case final description?)
            DescribingWords(part: section.id, description: description, onChange: onDescribe),
        ],
      ),
    );
  }

  Widget _step(
    String text, {
    required bool isChosen,
    required double height,
    required VoidCallback? onTap,
    String? label,
  }) => Choice(
    isChosen: isChosen,
    onTap: onTap,
    label: label,
    color: isChosen ? Palette.chosen : Palette.bark,
    minHeight: height,
    radius: 6,
    child: _Fitted(
      text,
      bold.copyWith(
        fontSize: height > 60 ? 23 : 18,
        color: isChosen
            ? Palette.espresso
            : onTap == null
            ? const Color(0xffa58c78)
            : Colors.white,
      ),
    ),
  );
}

class _Cups extends StatelessWidget {
  const _Cups({required this.protocol, required this.sheet, required this.onChange});

  final Protocol protocol;
  final Sheet sheet;
  final void Function(Sheet sheet) onChange;

  @override
  Widget build(BuildContext context) {
    final types = protocol.marks
        .where((m) => m.types != null && sheet.cups.any((cup) => cup.mark == m.id))
        .firstOrNull
        ?.types;
    final order = [for (final mark in protocol.marks) mark.label.toLowerCase()].join(', then ');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(header: true, child: Text('Cups', style: title(30))),
        const SizedBox(height: 18),
        _Parts(space: 6, [
          for (final (i, cup) in sheet.cups.indexed)
            _CupButton(
              name: 'Cup ${i + 1}',
              mark: protocol.marks.indexWhere((m) => m.id == cup.mark),
              markLabel: protocol.marks.where((m) => m.id == cup.mark).firstOrNull?.label,
              onTap: () => onChange(sheet.nextMark(protocol, i)),
            ),
        ]),
        const SizedBox(height: 16),
        if (types == null)
          Text('Tap a cup to mark it: $order.', style: quiet)
        else ...[
          const Text('What kind of defect?', style: bold),
          const SizedBox(height: 8),
          _Parts(space: 6, [
            for (final type in types)
              Choice(
                isChosen: sheet.defectType == type,
                onTap: () => onChange(sheet.withDefectType(type)),
                color: sheet.defectType == type ? Palette.defect : Colors.white,
                border: const BorderSide(color: Palette.defect, width: 1.5),
                radius: 24,
                padding: const EdgeInsets.symmetric(horizontal: 6),
                child: _Fitted(
                  capital(type),
                  bold.copyWith(color: sheet.defectType == type ? Colors.white : Palette.defect),
                ),
              ),
          ]),
        ],
        for (final check in protocol.checks) ...[
          const SizedBox(height: 20),
          Text(check.label, style: bold),
          const SizedBox(height: 8),
          _Parts(space: 6, [for (final (i, cup) in sheet.cups.indexed) _check(check, i, cup)]),
        ],
      ],
    );
  }

  Widget _check(CupCheckSection check, int index, Cup cup) {
    final passed = !cup.failed.contains(check.id);
    final points = passed ? check.pointsPerCup.toStringAsFixed(0) : '0';
    return Choice(
      isChosen: passed,
      onTap: () => onChange(sheet.toggleCheck(index, check.id)),
      label: '${check.label}, cup ${index + 1}, $points points',
      color: passed ? Palette.crema : Colors.white,
      border: passed ? null : const BorderSide(color: Palette.defect, width: 1.5),
      child: _Fitted(points, bold.copyWith(color: passed ? Palette.espresso : Palette.defect)),
    );
  }
}

class _CupButton extends StatelessWidget {
  const _CupButton({
    required this.name,
    required this.mark,
    required this.markLabel,
    required this.onTap,
  });

  final String name;

  /// Which mark of the form this cup has, or -1.
  final int mark;
  final String? markLabel;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: '$name, ${markLabel ?? 'same as the others'}',
    excludeSemantics: true,
    onTap: onTap,
    child: InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(7),
            child: AspectRatio(
              aspectRatio: 1,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: mark == 1 ? Palette.defect : null,
                  gradient: mark == 1 ? null : _coffee,
                  boxShadow: [
                    if (mark == 0) ...const [
                      BoxShadow(color: Palette.espresso, spreadRadius: 6),
                      BoxShadow(color: Palette.porcelain, spreadRadius: 3),
                    ] else
                      const BoxShadow(
                        color: Color(0x52281408),
                        blurRadius: 12,
                        offset: Offset(0, 4),
                      ),
                  ],
                ),
                child: mark == 1
                    ? const FractionallySizedBox(
                        widthFactor: 0.6,
                        heightFactor: 0.6,
                        child: FittedBox(child: Icon(Icons.close_rounded, color: Colors.white)),
                      )
                    : null,
              ),
            ),
          ),
          const SizedBox(height: 4),
          _Fitted(
            markLabel ?? name,
            TextStyle(fontSize: 14, fontWeight: markLabel == null ? null : FontWeight.w600),
          ),
        ],
      ),
    ),
  );

  static const _coffee = RadialGradient(
    radius: 0.5,
    colors: [
      Color(0xffb87a45),
      Color(0xff7a4526),
      Color(0xff3a1e10),
      Color(0xff20100a),
      Color(0xffb8aa9a),
      Colors.white,
      Color(0xfff4eee5),
      Color(0xffddd2c3),
    ],
    stops: [0, 0.26, 0.54, 0.67, 0.71, 0.81, 0.92, 1],
  );
}
