import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/decision.dart';
import '../core/lab.dart';
import '../core/lot.dart';
import '../theme.dart';
import '../widgets/choices.dart';
import '../widgets/controls.dart';
import '../widgets/decision_card.dart';
import '../widgets/photo_header.dart';

/// Approves or rejects a lot, or puts it on hold. The reason is always kept.
class DecideScreen extends StatefulWidget {
  const DecideScreen({
    super.key,
    required this.lab,
    required this.lot,
    required this.basis,
    required this.facts,
  });

  final Lab lab;
  final Lot lot;

  /// What this person sees, and so what the decision is about.
  final Basis basis;
  final Facts facts;

  @override
  State<DecideScreen> createState() => _DecideScreenState();
}

class _DecideScreenState extends State<DecideScreen> {
  late String _verdict = widget.lab.decisions.draftOf(widget.lot.id).verdict;
  late final _reason = TextEditingController(
    text: widget.lab.decisions.draftOf(widget.lot.id).reason,
  );
  String? _problem;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  void _changed() {
    widget.lab.decisions.keepDraft(widget.lot.id, _verdict, _reason.text);
    setState(() => _problem = null);
  }

  void _choose(String verdict) {
    HapticFeedback.selectionClick();
    _verdict = verdict;
    _changed();
  }

  void _save() {
    FocusScope.of(context).unfocus();
    final reason = _reason.text.trim();
    if (_verdict.isEmpty) {
      return setState(() => _problem = 'Choose what happens with this lot.');
    }
    if (reason.isEmpty) return setState(() => _problem = 'Write down why.');
    widget.lab.decisions
      ..add(widget.lot.id, (
        verdict: _verdict,
        reason: reason,
        basis: widget.basis,
        facts: widget.facts,
      ))
      ..forgetDraft(widget.lot.id);
    Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final missing = [
      for (final cell in widget.facts.cells)
        if (!cell.isKnown) factNames[cell.fact],
    ];
    return Scaffold(
      body: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            PhotoHeader(
              photo: 'lots',
              focus: const Alignment(0, 0.3),
              title: 'Decide about this lot',
              lead: widget.lot.name,
              leading: const HeaderBack(),
            ),
            SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(gap, 8, gap, 40),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    ..._head(
                      'What the lab knows',
                      'The newest result of each kind. The decision keeps a copy of it.',
                    ),
                    FactPanel(widget.facts),
                    ..._head(
                      'What happens with it?',
                      'You can decide again later. The old decision stays in the history.',
                    ),
                    for (final MapEntry(key: id, value: verdict) in verdicts.entries)
                      ChoiceRow(
                        verdict.action,
                        isSingle: true,
                        isChosen: _verdict == id,
                        onTap: () => _choose(id),
                      ),
                    const SizedBox(height: 28),
                    Labelled(
                      'Why?',
                      child: TextField(
                        controller: _reason,
                        maxLength: 500,
                        minLines: 4,
                        maxLines: 8,
                        textCapitalization: TextCapitalization.sentences,
                        decoration: const InputDecoration(counterText: ''),
                        onChanged: (_) => _changed(),
                      ),
                    ),
                    const SizedBox(height: 4),
                    const Text('Somebody should still understand it in a year.', style: quiet),
                    const SizedBox(height: 24),
                    if (_verdict == 'approved' && missing.isNotEmpty) ...[
                      Text(
                        'You are approving it without: ${missing.join(', ')}.',
                        style: const TextStyle(color: Palette.defect),
                      ),
                      const SizedBox(height: 16),
                    ],
                    if (_problem case final problem?) ...[
                      Notice(problem, isProblem: true),
                      const SizedBox(height: 16),
                    ],
                    GoldButton('Save the decision', onPressed: _save),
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
    Semantics(header: true, child: Text(words, style: title(34))),
    const SizedBox(height: 6),
    Text(hint, style: quiet),
    const SizedBox(height: 16),
  ];
}
