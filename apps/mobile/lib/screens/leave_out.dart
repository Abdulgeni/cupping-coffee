import 'package:flutter/material.dart';

import '../core/lab.dart';
import '../theme.dart';
import '../widgets/controls.dart';
import '../widgets/photo_header.dart';

/// The host keeps the scores of one cupper out of every average, for a reason that everybody
/// at the table reads. It can be undone, also after the reveal.
class LeaveOutScreen extends StatefulWidget {
  const LeaveOutScreen({
    super.key,
    required this.lab,
    required this.sessionId,
    required this.cupperId,
    required this.name,
  });

  final Lab lab;
  final String sessionId;
  final String cupperId;
  final String name;

  @override
  State<LeaveOutScreen> createState() => _LeaveOutScreenState();
}

class _LeaveOutScreenState extends State<LeaveOutScreen> {
  static const _longest = 200;

  final _reason = TextEditingController();
  bool _isBusy = false;
  String? _problem;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    FocusScope.of(context).unfocus();
    final reason = _reason.text.trim();
    if (reason.isEmpty) {
      return setState(() => _problem = 'Write why. Everybody at the table reads it.');
    }
    setState(() {
      _isBusy = true;
      _problem = null;
    });
    final problem = await widget.lab.leaveOut(widget.sessionId, widget.cupperId, reason);
    if (!mounted) return;
    if (problem == null) return Navigator.pop(context, true);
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
            title: 'Leave ${widget.name} out',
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
                    'The scores of ${widget.name} stay on the sheets, but no average counts '
                    'them: not this table, not the lots and not the panel agreement. You can '
                    'count them again later.',
                    style: quiet,
                  ),
                  const SizedBox(height: 24),
                  Labelled(
                    'Why?',
                    child: TextField(
                      controller: _reason,
                      maxLength: _longest,
                      minLines: 3,
                      maxLines: 6,
                      textCapitalization: TextCapitalization.sentences,
                      decoration: const InputDecoration(hintText: 'Still in training'),
                    ),
                  ),
                  const SizedBox(height: 20),
                  if (_problem case final problem?) ...[
                    Notice(problem, isProblem: true),
                    const SizedBox(height: 16),
                  ],
                  GoldButton(
                    _isBusy ? 'One moment\u2026' : 'Leave out',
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
