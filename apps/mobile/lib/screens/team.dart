import 'package:flutter/material.dart';

import '../core/api.dart';
import '../core/lab.dart';
import '../core/models.dart';
import '../core/words.dart';
import '../theme.dart';
import '../widgets/choices.dart';
import '../widgets/controls.dart';
import '../widgets/freshness.dart';
import '../widgets/photo_header.dart';
import '../widgets/secret_link.dart';
import 'member.dart';

/// The people of the lab. Only for admins.
class TeamScreen extends StatefulWidget {
  const TeamScreen({super.key, required this.lab});

  final Lab lab;

  @override
  State<TeamScreen> createState() => _TeamScreenState();
}

class _TeamScreenState extends State<TeamScreen> {
  final _email = TextEditingController();
  String _role = roles.keys.first;
  bool _isBusy = false;
  String? _problem;
  ({Invite invite, String link})? _made;

  Lab get _lab => widget.lab;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  Future<void> _load() => Future.wait([_lab.members.load(), _lab.invites.load()]);

  Future<void> _invite() async {
    FocusScope.of(context).unfocus();
    if (_email.text.trim().isEmpty) return setState(() => _problem = 'Fill in the email address.');
    setState(() {
      _isBusy = true;
      _problem = null;
      _made = null;
    });
    final (:invite, :link, :problem) = await _lab.invite(_email.text, _role);
    if (!mounted) return;
    setState(() {
      _isBusy = false;
      _problem = problem;
      if (invite == null || link == null) return;
      _made = (invite: invite, link: link);
      _email.clear();
    });
  }

  Future<void> _cancel(Invite invite) async {
    final problem = await _lab.cancelInvite(invite.id);
    if (!mounted) return;
    setState(() {
      _problem = problem;
      if (problem == null && _made?.invite.id == invite.id) _made = null;
    });
  }

  Future<void> _open(Member member) => Navigator.push(
    context,
    MaterialPageRoute<void>(
      builder: (_) => MemberScreen(lab: _lab, member: member),
    ),
  );

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SingleChildScrollView(
      child: ListenableBuilder(
        listenable: Listenable.merge([_lab.members, _lab.invites]),
        builder: (context, _) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const PhotoHeader(
              photo: 'lab',
              focus: Alignment(0, 0.48),
              title: 'Your team',
              leading: HeaderBack(),
            ),
            SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(gap, 8, gap, 40),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    ..._inviteForm(),
                    const SizedBox(height: 44),
                    Semantics(header: true, child: Text('In the lab', style: title(34))),
                    const SizedBox(height: 12),
                    ..._people(),
                    const SizedBox(height: 40),
                    Semantics(header: true, child: Text('Waiting to join', style: title(34))),
                    const SizedBox(height: 12),
                    ..._waiting(),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    ),
  );

  List<Widget> _inviteForm() => [
    Semantics(header: true, child: Text('Invite someone', style: title(34))),
    const SizedBox(height: 16),
    Labelled(
      'Email',
      child: TextField(
        controller: _email,
        keyboardType: TextInputType.emailAddress,
        autocorrect: false,
        textInputAction: TextInputAction.done,
      ),
    ),
    const SizedBox(height: 12),
    for (final MapEntry(key: id, value: words) in roles.entries)
      ChoiceRow(
        words,
        isChosen: _role == id,
        isSingle: true,
        onTap: () => setState(() => _role = id),
      ),
    const SizedBox(height: 20),
    if (_problem case final problem?) ...[
      Notice(problem, isProblem: true),
      const SizedBox(height: 16),
    ],
    GoldButton(
      _isBusy ? 'Making the link\u2026' : 'Make an invite link',
      onPressed: _isBusy ? null : _invite,
    ),
    if (_made case final made?) ...[
      const SizedBox(height: 20),
      SecretLink(
        key: ValueKey(made.invite.id),
        link: made.link,
        to: made.invite.email,
        rules: 'It works once, for 7 days, and is not shown again.',
        message:
            'You are invited to the Addis Exporter cupping lab. '
            'Open this link to join: ${made.link}\nIt works once, for 7 days.',
      ),
    ],
  ];

  List<Widget> _people() {
    final loader = _lab.members;
    final failure = loader.failure;
    return [
      Freshness(loader: loader, onRetry: _load),
      if (loader.value == null)
        failure == null
            ? const Skeleton(height: 72)
            : Notice(problem(failure), isProblem: true, action: 'Try again', onAction: _load),
      for (final member in [...?loader.value])
        _Line(
          title: member.name,
          text: member.email,
          end: Text(
            member.id == _lab.member.id ? '${capital(member.role)}, you' : capital(member.role),
            style: bold,
          ),
          onTap: member.id == _lab.member.id ? null : () => _open(member),
        ),
    ];
  }

  List<Widget> _waiting() {
    final invites = _lab.invites.value;
    return [
      if (invites != null && invites.isEmpty) const Text('No open invites.', style: quiet),
      if (invites == null && _lab.invites.failure == null) const Skeleton(height: 72),
      for (final invite in [...?invites])
        _Line(
          title: invite.email,
          text: '${capital(invite.role)}, until ${dayOf(invite.expiresAt)}',
          end: Semantics(
            label: 'Cancel the invite for ${invite.email}',
            excludeSemantics: true,
            button: true,
            onTap: () => _cancel(invite),
            child: LinkButton('Cancel', onPressed: () => _cancel(invite)),
          ),
        ),
    ];
  }
}

class _Line extends StatelessWidget {
  const _Line({required this.title, required this.text, required this.end, this.onTap});

  final String title;
  final String text;
  final Widget end;

  /// Opens the line. Null when there is nothing behind it.
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final line = _line();
    if (onTap == null) return line;
    return Semantics(
      button: true,
      child: InkWell(onTap: onTap, child: line),
    );
  }

  Widget _line() => Container(
    padding: const EdgeInsets.symmetric(vertical: 14),
    decoration: const BoxDecoration(
      border: Border(top: BorderSide(color: Palette.line)),
    ),
    child: Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(title, style: bold),
              Text(text, style: quiet),
            ],
          ),
        ),
        const SizedBox(width: 12),
        end,
        if (onTap != null) const Icon(Icons.chevron_right_rounded, color: Palette.muted),
      ],
    ),
  );
}
