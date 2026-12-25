import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../app.dart';
import '../core/api.dart';
import '../core/lab.dart';
import '../core/models.dart';
import '../core/words.dart';
import '../theme.dart';
import '../widgets/choices.dart';
import '../widgets/controls.dart';
import '../widgets/freshness.dart';
import '../widgets/photo_header.dart';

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
      _InviteLink(key: ValueKey(made.invite.id), email: made.invite.email, link: made.link),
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
          end: Text(capital(member.role), style: bold),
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
  const _Line({required this.title, required this.text, required this.end});

  final String title;
  final String text;
  final Widget end;

  @override
  Widget build(BuildContext context) => Container(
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
      ],
    ),
  );
}

class _InviteLink extends StatefulWidget {
  const _InviteLink({super.key, required this.email, required this.link});

  final String email;
  final String link;

  @override
  State<_InviteLink> createState() => _InviteLinkState();
}

class _InviteLinkState extends State<_InviteLink> {
  bool _isCopied = false;

  Future<void> _copy() async {
    await Clipboard.setData(ClipboardData(text: widget.link));
    if (mounted) setState(() => _isCopied = true);
  }

  Future<void> _share() => AppScope.of(context).sharing.text(
    'You are invited to the Addis Exporter cupping lab. Open this link to join: ${widget.link}\n'
    'It works once, for 7 days.',
  );

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(color: Palette.crema, borderRadius: BorderRadius.circular(12)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text.rich(
            TextSpan(
              text: 'Send this link only to ',
              children: [
                TextSpan(text: widget.email, style: bold),
                const TextSpan(text: '. It works once, for 7 days, and is not shown again.'),
              ],
            ),
          ),
          const SizedBox(height: 16),
          GoldButton('Send the link', onPressed: _share),
          const SizedBox(height: 4),
          LinkButton(_isCopied ? 'Copied' : 'Copy the link', onPressed: _copy),
        ],
      ),
    ),
  );
}
