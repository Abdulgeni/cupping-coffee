import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/ecx.dart';
import '../core/ecx_sheets.dart';
import '../core/green.dart';
import '../core/lab.dart';
import '../core/lot.dart';
import '../core/words.dart';
import '../theme.dart';
import '../widgets/choices.dart';
import '../widgets/controls.dart';
import '../widgets/ecx_card.dart';
import '../widgets/photo_header.dart';

/// Works out the grade that the ECX would give. It can go on with an older sheet.
class EcxScreen extends StatefulWidget {
  const EcxScreen({super.key, required this.lab, required this.lot, this.from, this.green});

  final Lab lab;
  final Lot lot;

  /// The sheet that is completed or corrected.
  final EcxGrading? from;

  /// The newest grading of the green beans, for a new sheet.
  final Grading? green;

  @override
  State<EcxScreen> createState() => _EcxScreenState();
}

class _EcxScreenState extends State<EcxScreen> {
  static const _typed = ['primary', 'secondaryGrams', 'moisture', 'screen14', 'remarks'];

  late EcxDraft _draft = _kept() ?? _start();
  late bool _isKept = _kept() != null;
  late final Map<String, TextEditingController> _fields = {
    for (final key in _typed) key: TextEditingController(text: _draft[key]),
  };
  String? _problem;

  /// The last sheet without mistakes, so something half typed does not make the result jump.
  EcxSheet? _soFar;

  EcxSheets get _sheets => widget.lab.ecx;
  String? get _from => widget.from?.id;
  EcxDraft? _kept() => _sheets.draftOf(widget.lot.id, _from);
  EcxDraft _start() => switch (widget.from) {
    final from? => EcxDraft.of(from.sheet),
    null => EcxDraft.fresh(widget.lot.process, widget.green?.green),
  };

  @override
  void dispose() {
    for (final field in _fields.values) {
      field.dispose();
    }
    super.dispose();
  }

  void _set(String key, String value) {
    _draft[key] = value;
    _sheets.keepDraft(widget.lot.id, _from, _draft);
    setState(() {
      _isKept = true;
      _problem = null;
    });
  }

  void _choose(String key, String value) {
    HapticFeedback.selectionClick();
    // A second tap takes a word back, but the process always stays chosen.
    _set(key, key != 'kind' && _draft[key] == value ? '' : value);
  }

  void _startAgain() {
    _sheets.forgetDraft(widget.lot.id, _from);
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
    final (:sheet, :problem) = _draft.check();
    if (sheet == null || sheet.total == 0) {
      return setState(() => _problem = problem ?? 'Nothing is filled in yet.');
    }
    _sheets
      ..add(widget.lot.id, sheet)
      ..forgetDraft(widget.lot.id, _from);
    Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final sheet = _soFar = _draft.check().sheet ?? _soFar;
    final isNatural = _draft['kind'] == 'unwashed';
    final green = widget.from == null ? widget.green : null;
    final share = sheet?.secondaryShare;
    return Scaffold(
      bottomNavigationBar: sheet == null
          ? null
          : ColoredBox(
              color: Palette.espresso,
              child: SafeArea(
                top: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(gap, 12, gap, 12),
                  child: EcxLine(sheet),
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
              title: switch (widget.from?.sheet) {
                null => 'Work out the ECX grade',
                final from when from.grade == null => 'Complete the ECX sheet',
                _ => 'Correct the ECX sheet',
              },
              lead: widget.from == null
                  ? widget.lot.name
                  : '${widget.lot.name}. The old one stays in the history.',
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
                    ..._head(
                      'Process',
                      'The ECX has one table for washed coffee and one for natural coffee.',
                    ),
                    _Steps(
                      {for (final MapEntry(:key, :value) in ecxKinds.entries) key: (value, null)},
                      chosen: _draft['kind'],
                      columns: 2,
                      onChoose: (kind) => _choose('kind', kind),
                    ),
                    ..._head(
                      'Raw beans',
                      [
                        'Up to 40 points. Use a sample of $sampleGrams g.',
                        if (green != null)
                          'What the grading of ${dateOf(green.gradedAt)} found is filled in '
                              'already.',
                      ].join(' '),
                    ),
                    _number(
                      'primary',
                      'Primary defects (beans)',
                      note:
                          _earned(sheet, 'primary') ??
                          'Full black, full sour, fungus, insect damage, foreign matter',
                    ),
                    _number(
                      'secondaryGrams',
                      'Secondary defects (g)',
                      note: share == null
                          ? 'Weigh all beans with a lighter defect together'
                          : '${amount(share)}% of the sample, ${_earned(sheet, 'secondary')}',
                    ),
                    if (!isNatural) ...[_words('shape'), _words('color')],
                    _words('odor', 'How much do the beans smell of something other than coffee?'),
                    ..._head(
                      'Cup',
                      'Up to 60 points. Taste five cups of the sample. '
                          'You can save now, and add the cup later.',
                    ),
                    _words('cleanness', 'A bad cup has a strange taste or smell.'),
                    _words('acidity'),
                    _words('body'),
                    _words('flavor'),
                    ..._head(
                      'For export',
                      'These two give no points. The ECX asks for them before export.',
                    ),
                    _number('moisture', 'Moisture (%)', note: 'At most 11.5'),
                    _number('screen14', 'On screen 14 or larger (%)', note: 'At least 85'),
                    Labelled(
                      'Remarks',
                      child: TextField(
                        controller: _fields['remarks'],
                        maxLength: 300,
                        minLines: 3,
                        maxLines: 6,
                        textCapitalization: TextCapitalization.sentences,
                        decoration: const InputDecoration(counterText: ''),
                        onChanged: (text) => _set('remarks', text),
                      ),
                    ),
                    const SizedBox(height: 20),
                    for (final problem in sheet?.problems ?? const <String>[])
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Text(problem, style: const TextStyle(color: Palette.defect)),
                      ),
                    const SizedBox(height: 8),
                    if (_problem case final problem?) ...[
                      Notice(problem, isProblem: true),
                      const SizedBox(height: 16),
                    ],
                    GoldButton('Save the sheet', onPressed: _save),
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

  static String? _earned(EcxSheet? sheet, String part) => switch (sheet?.pointsOf(part)) {
    final points? => '$points of ${sheet!.mostOf(part)} points',
    null => null,
  };

  List<Widget> _head(String words, String hint) => [
    const SizedBox(height: 36),
    Semantics(header: true, child: Text(words, style: title(34))),
    const SizedBox(height: 6),
    Text(hint, style: quiet),
    const SizedBox(height: 16),
  ];

  Widget _number(String key, String label, {required String note}) => Padding(
    padding: const EdgeInsets.only(bottom: 16),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Labelled(
          label,
          child: TextField(
            controller: _fields[key],
            maxLength: 6,
            keyboardType: TextInputType.numberWithOptions(decimal: key != 'primary'),
            textInputAction: TextInputAction.next,
            decoration: const InputDecoration(counterText: ''),
            onChanged: (text) => _set(key, text),
          ),
        ),
        const SizedBox(height: 4),
        Text(note, style: quiet),
      ],
    ),
  );

  Widget _words(String part, [String? hint]) => Padding(
    padding: const EdgeInsets.only(top: 12, bottom: 16),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(ecxParts[part]!, style: bold.copyWith(fontSize: 18)),
        if (hint != null) Text(hint, style: quiet),
        const SizedBox(height: 10),
        _Steps(
          {
            for (final MapEntry(:key, :value) in ecxSteps[part]!.entries)
              key: (value.name, value.points),
          },
          chosen: _draft[part],
          columns: 3,
          onChoose: (step) => _choose(part, step),
        ),
      ],
    ),
  );
}

/// The words of the ECX for one part, the best one first, with the points that each one gives.
class _Steps extends StatelessWidget {
  const _Steps(this.steps, {required this.chosen, required this.columns, required this.onChoose});

  final Map<String, (String, int?)> steps;
  final String chosen;
  final int columns;
  final void Function(String step) onChoose;

  static const _space = 8.0;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      final isLarge = MediaQuery.textScalerOf(context).scale(16) > 21;
      final count = isLarge ? columns - 1 : columns;
      final width = (box.maxWidth - _space * (count - 1)) / count;
      return Wrap(
        spacing: _space,
        runSpacing: _space,
        children: [
          for (final MapEntry(key: id, value: (name, points)) in steps.entries)
            SizedBox(
              width: width,
              child: Choice(
                isChosen: chosen == id,
                onTap: () => onChoose(id),
                color: chosen == id ? Palette.chosen : Colors.white,
                border: BorderSide(
                  color: chosen == id ? Palette.goldDark : Palette.line,
                  width: 1.5,
                ),
                minHeight: points == null ? 54 : 70,
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 8),
                child: SizedBox(
                  width: double.infinity,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        name,
                        textAlign: TextAlign.center,
                        style: (chosen == id ? bold : const TextStyle()).copyWith(
                          fontSize: 15.5,
                          height: 1.2,
                        ),
                      ),
                      if (points != null) Text('$points', style: quiet.copyWith(fontSize: 15.5)),
                    ],
                  ),
                ),
              ),
            ),
        ],
      );
    },
  );
}
