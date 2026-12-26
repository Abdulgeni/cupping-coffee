import 'package:flutter/material.dart';

import '../core/lab.dart';
import '../core/lot.dart';
import '../core/words.dart';
import '../theme.dart';
import '../widgets/choices.dart';
import '../widgets/controls.dart';
import '../widgets/photo_header.dart';

/// Makes a new lot, or changes the one that is given. It closes with the id of the lot.
class LotFormScreen extends StatefulWidget {
  const LotFormScreen({super.key, required this.lab, this.lot});

  final Lab lab;
  final Lot? lot;

  @override
  State<LotFormScreen> createState() => _LotFormScreenState();
}

class _LotFormScreenState extends State<LotFormScreen> {
  static const _years = 4;

  late LotDraft _draft = widget.lab.lots.draftOf(_id) ?? _start();
  late bool _isKept = widget.lab.lots.draftOf(_id) != null;
  final Map<String, TextEditingController> _fields = {};
  bool _isBusy = false;
  String? _problem;

  String? get _id => widget.lot?.id;
  LotDraft _start() =>
      widget.lot == null ? LotDraft.fresh(DateTime.now()) : LotDraft.of(widget.lot!);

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
    widget.lab.lots.keepDraft(_id, _draft);
    setState(() => _isKept = true);
  }

  void _startAgain() {
    widget.lab.lots.forgetDraft(_id);
    setState(() {
      _draft = _start();
      _isKept = false;
      _problem = null;
      for (final MapEntry(:key, :value) in _fields.entries) {
        value.text = _draft[key];
      }
    });
  }

  Future<void> _save() async {
    FocusScope.of(context).unfocus();
    final lots = widget.lab.lots;
    final (:fields, :problem) = _draft.check();
    if (fields == null) return setState(() => _problem = problem);
    var id = _id;
    if (id == null) {
      id = lots.add(fields);
    } else {
      setState(() {
        _isBusy = true;
        _problem = null;
      });
      final problem = await lots.change(id, fields);
      if (problem != null) {
        if (!mounted) return;
        return setState(() {
          _isBusy = false;
          _problem = problem;
        });
      }
    }
    lots.forgetDraft(_id);
    if (mounted) Navigator.pop(context, id);
  }

  @override
  Widget build(BuildContext context) {
    final isNew = widget.lot == null;
    return Scaffold(
      body: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            PhotoHeader(
              photo: 'lots',
              focus: const Alignment(0, 0.3),
              title: isNew ? 'Add a lot' : 'Change the lot',
              leading: const HeaderBack(),
            ),
            SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(gap, 8, gap, 40),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      isNew
                          ? 'Only the name is needed. It also works without internet.'
                          : widget.lab.lots.isWaiting(_id!)
                          ? 'This lot is only on your phone, so this works without internet.'
                          : 'Old results stay as they were. Saving needs internet.',
                      style: quiet,
                    ),
                    ..._coffee(),
                    ..._origin(),
                    ..._store(),
                    const SizedBox(height: 28),
                    if (_problem case final problem?) ...[
                      Notice(problem, isProblem: true),
                      const SizedBox(height: 16),
                    ],
                    GoldButton(
                      _isBusy
                          ? 'Saving\u2026'
                          : isNew
                          ? 'Save the lot'
                          : 'Save the changes',
                      onPressed: _isBusy ? null : _save,
                    ),
                    if (_isKept && !_isBusy) LinkButton('Start again', onPressed: _startAgain),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  List<Widget> _coffee() {
    final typed = _draft['region'].trim().toLowerCase();
    final isKnown = regions.any((region) => region.toLowerCase() == typed);
    final now = harvestOf(DateTime.now());
    final years = {for (var ago = 0; ago < _years; ago++) '${now - ago}', _draft['harvest']}
      ..remove('');
    return [
      ..._head('The coffee'),
      _text('name', 'Name', hint: 'Kochere Hafursa'),
      _text('region', 'Region'),
      if (!isKnown)
        _choices('region', {
          for (final region in regions)
            if (region.toLowerCase().contains(typed)) region: region,
        }),
      _choices('process', processes, label: 'Process'),
      _choices('grade', {
        '': 'Not known',
        for (final grade in grades) grade: gradeName(grade),
      }, label: 'Grade'),
      _choices('harvest', {
        for (final year in years) year: harvestName(int.tryParse(year) ?? now),
        '': 'Not known',
      }, label: 'Harvest'),
    ];
  }

  List<Widget> _origin() => [
    ..._head('Where it grew'),
    _text('station', 'Washing station or farm'),
    _text('place', 'Woreda and kebele', hint: 'Kochere, Hafursa'),
    _number('altitudeFrom', 'Altitude from, in meters', hint: '1950'),
    _number('altitudeTo', 'Altitude to, in meters', hint: '2200'),
    _text('variety', 'Variety', hint: '74110, 74112'),
  ];

  List<Widget> _store() => [
    ..._head('In the store'),
    _number('bags', 'Bags'),
    _number('bagKg', 'Kilos in one bag'),
    _number('moisture', 'Moisture, in percent', hint: '10.8'),
    _text('reference', 'Lot number'),
    _text('remarks', 'Remarks', lines: 3),
    const Padding(
      padding: EdgeInsets.only(top: 6),
      child: Text('Only judges and admins see the remarks. They are not in the PDF.', style: quiet),
    ),
  ];

  List<Widget> _head(String words) => [
    const SizedBox(height: 36),
    Semantics(header: true, child: Text(words, style: title(34))),
  ];

  Widget _text(String key, String label, {String? hint, int lines = 1}) => Padding(
    padding: const EdgeInsets.only(top: 16),
    child: Labelled(
      label,
      child: TextField(
        controller: _field(key),
        maxLength: LotDraft.longest(key),
        minLines: lines,
        maxLines: lines == 1 ? 1 : lines + 3,
        textCapitalization: lines == 1 ? TextCapitalization.words : TextCapitalization.sentences,
        textInputAction: lines == 1 ? TextInputAction.next : TextInputAction.newline,
        decoration: InputDecoration(counterText: '', hintText: hint),
        onChanged: (text) => _set(key, text),
      ),
    ),
  );

  Widget _number(String key, String label, {String? hint}) => Padding(
    padding: const EdgeInsets.only(top: 16),
    child: Labelled(
      label,
      child: TextField(
        controller: _field(key),
        maxLength: LotDraft.longest(key),
        keyboardType: const TextInputType.numberWithOptions(decimal: true),
        textInputAction: TextInputAction.next,
        decoration: InputDecoration(counterText: '', hintText: hint),
        onChanged: (text) => _set(key, text),
      ),
    ),
  );

  /// Words to tap in place of typing. A value with a field above it fills that field.
  Widget _choices(String key, Map<String, String> words, {String? label}) => Padding(
    padding: EdgeInsets.only(top: label == null ? 10 : 20),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (label != null) ...[Text(label, style: bold), const SizedBox(height: 8)],
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final MapEntry(key: value, value: text) in words.entries)
              Choice(
                isChosen: label != null && _draft[key] == value,
                onTap: () {
                  _fields[key]?.text = value;
                  _set(key, value);
                },
                color: label != null && _draft[key] == value ? Palette.chosen : Palette.crema,
                radius: 24,
                padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
                child: Text(text, style: label != null && _draft[key] == value ? bold : null),
              ),
          ],
        ),
      ],
    ),
  );
}
