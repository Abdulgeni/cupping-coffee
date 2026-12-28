import 'package:flutter/material.dart';

import '../core/lab.dart';
import '../core/models.dart';
import '../theme.dart';
import '../widgets/choices.dart';
import '../widgets/controls.dart';
import '../widgets/photo_header.dart';

/// A cupper asks the host to open a locked sheet again.
class AskCorrectionScreen extends StatefulWidget {
  const AskCorrectionScreen({super.key, required this.lab, required this.session});

  final Lab lab;
  final SessionDetail session;

  @override
  State<AskCorrectionScreen> createState() => _AskCorrectionScreenState();
}

class _AskCorrectionScreenState extends State<AskCorrectionScreen> {
  static const _longest = 200;

  final _reason = TextEditingController();
  late final List<String> _locked = [
    for (final sheet in widget.session.mySheets ?? const <MySheet>[])
      if (sheet.total != null && sheet.correction == null) sheet.coffeeId,
  ];
  late String? _coffeeId = _locked.length == 1 ? _locked.single : null;
  bool _isBusy = false;
  String? _problem;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    FocusScope.of(context).unfocus();
    final coffeeId = _coffeeId;
    final reason = _reason.text.trim();
    if (coffeeId == null) return setState(() => _problem = 'Choose the coffee.');
    if (reason.isEmpty) return setState(() => _problem = 'Write what went wrong.');
    setState(() {
      _isBusy = true;
      _problem = null;
    });
    final problem = await widget.lab.askCorrection(widget.session.id, coffeeId, reason);
    if (!mounted) return;
    if (problem == null) return Navigator.pop(context);
    setState(() {
      _isBusy = false;
      _problem = problem;
    });
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SingleChildScrollView(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          PhotoHeader(
            photo: 'table',
            focus: const Alignment(0, 0.36),
            title: 'Fix a mistake',
            lead: widget.session.name,
            leading: const HeaderBack(),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(gap, 8, gap, 40),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text(
                    'The host can open your sheet again until the reveal. After the reveal, '
                    'everyone at this table can read your reason and your score before and after.',
                    style: quiet,
                  ),
                  const SizedBox(height: 28),
                  const Text('Which coffee?', style: bold),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final id in _locked)
                        Choice(
                          isChosen: _coffeeId == id,
                          onTap: () => setState(() => _coffeeId = id),
                          color: _coffeeId == id ? Palette.chosen : Palette.crema,
                          radius: 12,
                          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
                          child: Text(widget.session.codeOf(id), style: number(25)),
                        ),
                    ],
                  ),
                  const SizedBox(height: 24),
                  Labelled(
                    'What went wrong?',
                    child: TextField(
                      controller: _reason,
                      maxLength: _longest,
                      minLines: 3,
                      maxLines: 6,
                      textCapitalization: TextCapitalization.sentences,
                      decoration: const InputDecoration(
                        hintText: 'I tapped 3 for acidity, but I meant 8',
                      ),
                    ),
                  ),
                  const SizedBox(height: 20),
                  if (_problem case final problem?) ...[
                    Notice(problem, isProblem: true),
                    const SizedBox(height: 16),
                  ],
                  GoldButton(
                    _isBusy ? 'One moment\u2026' : 'Ask the host',
                    onPressed: _isBusy ? null : _send,
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    ),
  );
}
