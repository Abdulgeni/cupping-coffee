import 'package:flutter/material.dart';

import '../core/lab.dart';
import '../core/models.dart';
import '../core/words.dart';
import '../theme.dart';
import '../widgets/choices.dart';
import '../widgets/controls.dart';
import '../widgets/photo_header.dart';
import '../widgets/secret_link.dart';

enum _Work { role, link }

/// One person of the team, and what an admin can change about them.
class MemberScreen extends StatefulWidget {
  const MemberScreen({super.key, required this.lab, required this.member});

  final Lab lab;
  final Member member;

  @override
  State<MemberScreen> createState() => _MemberScreenState();
}

class _MemberScreenState extends State<MemberScreen> {
  late String _savedRole = widget.member.role;
  late String _role = _savedRole;
  _Work? _busy;
  String? _note;
  String? _roleProblem;
  String? _linkProblem;
  String? _link;

  Future<void> _saveRole() async {
    final role = _role;
    setState(() {
      _busy = _Work.role;
      _note = _roleProblem = null;
    });
    final problem = await widget.lab.changeRole(widget.member.id, role);
    if (!mounted) return;
    setState(() {
      _busy = null;
      _roleProblem = problem;
      if (problem != null) return;
      _savedRole = role;
      _note = '${widget.member.name} is a $role now.';
    });
  }

  Future<void> _makeLink() async {
    setState(() {
      _busy = _Work.link;
      _linkProblem = null;
    });
    final (:link, :problem) = await widget.lab.passwordLink(widget.member.id);
    if (!mounted) return;
    setState(() {
      _busy = null;
      _link = link;
      _linkProblem = problem;
    });
  }

  Future<void> _remove() async {
    final isDone = await confirm(
      context,
      question: 'Remove ${widget.member.name}?',
      details:
          'They are signed out everywhere at once. Their scores stay in the old results, and you '
          'can invite them again later.\n\n'
          'If they set a table that is not revealed yet, it becomes yours. You will see its names, '
          'so your own scores on it will not count.',
      action: 'Remove',
      run: () => widget.lab.removeMember(widget.member.id),
    );
    if (isDone && mounted) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SingleChildScrollView(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          PhotoHeader(
            photo: 'lab',
            focus: const Alignment(0, 0.48),
            title: widget.member.name,
            lead: widget.member.email,
            leading: const HeaderBack(),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(gap, 8, gap, 40),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  ..._roles(),
                  const SizedBox(height: 44),
                  ..._password(),
                  const SizedBox(height: 32),
                  Center(
                    child: LinkButton(
                      'Remove from the team',
                      isDanger: true,
                      onPressed: _busy == null ? _remove : null,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    ),
  );

  List<Widget> _roles() => [
    Semantics(header: true, child: Text('Role', style: title(34))),
    const SizedBox(height: 8),
    for (final MapEntry(key: id, value: words) in roles.entries)
      ChoiceRow(
        words,
        isChosen: _role == id,
        isSingle: true,
        onTap: () => setState(() {
          _role = id;
          _note = null;
        }),
      ),
    const SizedBox(height: 20),
    if (_roleProblem case final problem?) ...[
      Notice(problem, isProblem: true),
      const SizedBox(height: 16),
    ],
    if (_note case final note?) Notice(note),
    if (_note == null)
      GoldButton(
        _busy == _Work.role ? 'Saving\u2026' : 'Save the role',
        onPressed: _busy == null && _role != _savedRole ? _saveRole : null,
      ),
  ];

  List<Widget> _password() => [
    Semantics(header: true, child: Text('Forgot the password?', style: title(34))),
    const SizedBox(height: 8),
    if (_link case final link?) ...[
      const SizedBox(height: 8),
      SecretLink(
        link: link,
        to: widget.member.name,
        rules:
            'It works once, for 24 hours, and is not shown again. '
            'The old password works until then.',
        message:
            'Choose a new password for the Addis Exporter cupping lab: $link\n'
            'This link works once, for 24 hours.',
      ),
    ] else ...[
      const Text(
        'Make a link, and send it. They choose the new password themselves.',
        style: quiet,
      ),
      const SizedBox(height: 20),
      if (_linkProblem case final problem?) ...[
        Notice(problem, isProblem: true),
        const SizedBox(height: 16),
      ],
      OutlineButton(
        _busy == _Work.link ? 'Making the link\u2026' : 'Make a new password link',
        onPressed: _busy == null ? _makeLink : null,
      ),
    ],
  ];
}
