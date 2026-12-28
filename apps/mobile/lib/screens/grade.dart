import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/gradings.dart';
import '../core/green.dart';
import '../core/lab.dart';
import '../core/lot.dart';
import '../core/words.dart';
import '../theme.dart';
import '../widgets/choices.dart';
import '../widgets/controls.dart';
import '../widgets/green_result.dart';
import '../widgets/photo_header.dart';

/// Counts the defects in the green beans of a lot. It can start from an older grading.
class GradeScreen extends StatefulWidget {
  const GradeScreen({super.key, required this.lab, required this.lot, this.from});

  final Lab lab;
  final Lot lot;

  /// The grading that has a mistake.
  final Green? from;

  @override
  State<GradeScreen> createState() => _GradeScreenState();
}

class _GradeScreenState extends State<GradeScreen> {
  late GreenDraft _draft = _kept() ?? _start();
  late bool _isKept = _kept() != null;
  final Map<String, TextEditingController> _fields = {};
  String? _problem;

  Gradings get _gradings => widget.lab.gradings;
  bool get _isCorrection => widget.from != null;
  GreenDraft? _kept() => _gradings.draftOf(widget.lot.id, isCorrection: _isCorrection);
  GreenDraft _start() => switch (widget.from) {
    null => GreenDraft(),
    final green => GreenDraft.of(green),
  };

  TextEditingController _field(String key) =>
      _fields[key] ??= TextEditingController(text: _draft[key]);

  @override
  void dispose() {
    for (final field in _fields.values) {
      field.dispose();
    }
    super.dispose();
  }

  void _set(String key, String value) {
    _draft[key] = value;
    _gradings.keepDraft(widget.lot.id, _draft, isCorrection: _isCorrection);
    setState(() {
      _isKept = true;
      _problem = null;
    });
  }

  void _add(String defect, int more) {
    HapticFeedback.selectionClick();
    final beans = (int.tryParse(_draft[defect]) ?? 0) + more;
    final text = beans > 0 ? '$beans' : '';
    _field(defect).text = text;
    _set(defect, text);
  }

  void _startAgain() {
    _gradings.forgetDraft(widget.lot.id, isCorrection: _isCorrection);
    setState(() {
      _draft = _start();
      _isKept = false;
      _problem = null;
      for (final MapEntry(:key, :value) in _fields.entries) {
        value.text = _draft[key];
      }
    });
  }

  void _save() {
    FocusScope.of(context).unfocus();
    final (:green, :problem) = _draft.check();
    if (green == null) return setState(() => _problem = problem);
    _gradings
      ..add(widget.lot.id, green)
      ..forgetDraft(widget.lot.id, isCorrection: _isCorrection);
    Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final soFar = _draft.soFar;
    final isClean = soFar.beans.isEmpty && soFar.reasons.isEmpty;
    return Scaffold(
      bottomNavigationBar: ColoredBox(
        color: Palette.espresso,
        child: SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(gap, 12, gap, 12),
            child: GreenResult(soFar, words: isClean ? 'No defects yet' : soFar.verdict),
          ),
        ),
      ),
      body: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            PhotoHeader(
              photo: 'lots',
              focus: const Alignment(0, 0.3),
              title: _isCorrection ? 'Correct the grading' : 'Grade the green beans',
              lead: _isCorrection
                  ? '${widget.lot.name}. The old one stays in the history.'
                  : widget.lot.name,
              leading: const HeaderBack(),
            ),
            SafeArea(
              top: false,
              bottom: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(gap, 8, gap, 40),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    ..._category(1),
                    ..._category(2),
                    ..._sizes(),
                    ..._rest(),
                    const SizedBox(height: 28),
                    if (_problem case final problem?) ...[
                      Notice(problem, isProblem: true),
                      const SizedBox(height: 16),
                    ],
                    GoldButton('Save the grading', onPressed: _save),
                    if (_isKept) LinkButton('Start again', onPressed: _startAgain),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  List<Widget> _head(String words, String hint) => [
    const SizedBox(height: 36),
    Semantics(header: true, child: Text(words, style: title(26))),
    const SizedBox(height: 6),
    Text(hint, style: quiet),
    const SizedBox(height: 12),
  ];

  List<Widget> _category(int category) => [
    if (category == 1)
      ..._head(
        'Category 1, serious',
        'Weigh $sampleGrams g and spread it on something black. '
            'Count a bean once, for its worst defect.',
      )
    else
      ..._head('Category 2, lighter', 'Up to $mostCategory2 full defects are allowed here.'),
    for (final defect in defects)
      if (defect.category == category)
        _Counter(
          defect,
          beans: int.tryParse(_draft[defect.id]) ?? 0,
          field: _field(defect.id),
          onType: (text) => _set(defect.id, text),
          onAdd: (more) => _add(defect.id, more),
        ),
  ];

  List<Widget> _sizes() {
    final grams = _draft.grams;
    final green = _draft.check().green;
    return [
      ..._head(
        'Size',
        'The grams that stay on each screen. Leave it empty if you did not sieve the sample.',
      ),
      LayoutBuilder(
        builder: (context, box) {
          final isLarge = MediaQuery.textScalerOf(context).scale(16) > 24;
          final width = isLarge ? box.maxWidth : (box.maxWidth - 14) / 2;
          return Wrap(
            spacing: 14,
            runSpacing: 14,
            children: [
              for (final screen in screens)
                SizedBox(width: width, child: _number(screen, screenName(screen))),
            ],
          );
        },
      ),
      if (grams > 0)
        Padding(
          padding: const EdgeInsets.only(top: 14),
          child: Text(
            [
              '${amount(grams)} of $sampleGrams g',
              if (green != null && green.grams.isNotEmpty) green.size,
            ].join('. '),
            style: bold,
          ),
        ),
    ];
  }

  List<Widget> _rest() => [
    ..._head('Water, color and smell', 'Fill in what you measured. The rest can stay empty.'),
    _number('moisture', 'Moisture (%)', hint: '10.8'),
    if (moistureProblem(double.tryParse(_draft['moisture'].replaceFirst(',', '.')))
        case final problem?)
      Padding(
        padding: const EdgeInsets.only(top: 6),
        child: Text(problem, style: const TextStyle(color: Palette.defect)),
      ),
    const SizedBox(height: 16),
    _number('waterActivity', 'Water activity (aw)', hint: '0.55'),
    const SizedBox(height: 20),
    _choices('color', 'Color', {'': 'Not checked', ...colors}),
    const SizedBox(height: 20),
    _choices('odor', 'Smell', const {
      '': 'Not checked',
      'clean': 'Only green coffee',
      'strange': 'Something else',
    }),
    const SizedBox(height: 20),
    Labelled(
      'Remarks',
      child: TextField(
        controller: _field('remarks'),
        maxLength: 300,
        minLines: 3,
        maxLines: 6,
        textCapitalization: TextCapitalization.sentences,
        decoration: const InputDecoration(counterText: ''),
        onChanged: (text) => _set('remarks', text),
      ),
    ),
  ];

  Widget _number(String key, String label, {String? hint}) => Labelled(
    label,
    child: TextField(
      controller: _field(key),
      maxLength: 6,
      keyboardType: const TextInputType.numberWithOptions(decimal: true),
      textInputAction: TextInputAction.next,
      decoration: InputDecoration(counterText: '', hintText: hint),
      onChanged: (text) => _set(key, text),
    ),
  );

  Widget _choices(String key, String label, Map<String, String> words) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(label, style: bold),
      const SizedBox(height: 8),
      Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          for (final MapEntry(key: value, value: text) in words.entries)
            Choice(
              isChosen: _draft[key] == value,
              onTap: () => _set(key, value),
              color: _draft[key] == value ? Palette.chosen : Palette.crema,
              radius: 24,
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
              child: Text(text, style: _draft[key] == value ? bold : null),
            ),
        ],
      ),
    ],
  );
}

/// One defect, and how many beans have it.
class _Counter extends StatelessWidget {
  const _Counter(
    this.defect, {
    required this.beans,
    required this.field,
    required this.onType,
    required this.onAdd,
  });

  final Defect defect;
  final int beans;
  final TextEditingController field;
  final void Function(String text) onType;
  final void Function(int more) onAdd;

  @override
  Widget build(BuildContext context) {
    final (id: _, :name, category: _, :perFull) = defect;
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 10),
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: Palette.line)),
      ),
      child: Row(
        children: [
          DefectPicture(defect.id),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(name, style: bold.copyWith(fontSize: 17, height: 1.25)),
                Text(
                  perFull == 1
                      ? 'Each one is full'
                      : beans == 0
                      ? '$perFull make one full'
                      : '${beans ~/ perFull} full, $perFull make one',
                  style: quiet.copyWith(fontSize: 14.5),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          DecoratedBox(
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(28),
              border: Border.all(color: beans > 0 ? Palette.goldDark : Palette.line, width: 1.5),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                IconButton(
                  tooltip: 'One ${name.toLowerCase()} less',
                  constraints: const BoxConstraints.tightFor(width: 48, height: 52),
                  icon: const Icon(Icons.remove_rounded),
                  onPressed: beans == 0 ? null : () => onAdd(-1),
                ),
                SizedBox(
                  width: 44,
                  child: MediaQuery.withClampedTextScaling(
                    maxScaleFactor: 1.2,
                    child: Semantics(
                      label: name,
                      child: TextField(
                        controller: field,
                        maxLength: 4,
                        textAlign: TextAlign.center,
                        style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w600),
                        keyboardType: TextInputType.number,
                        inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                        decoration: const InputDecoration(
                          counterText: '',
                          hintText: '0',
                          filled: false,
                          contentPadding: EdgeInsets.zero,
                          border: InputBorder.none,
                          enabledBorder: InputBorder.none,
                          focusedBorder: UnderlineInputBorder(
                            borderSide: BorderSide(color: Palette.goldDark, width: 2),
                          ),
                        ),
                        onChanged: onType,
                      ),
                    ),
                  ),
                ),
                IconButton(
                  tooltip: 'One ${name.toLowerCase()} more',
                  constraints: const BoxConstraints.tightFor(width: 48, height: 52),
                  icon: const Icon(Icons.add_rounded),
                  onPressed: () => onAdd(1),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
