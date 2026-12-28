import 'package:flutter/material.dart';

import '../core/lab.dart';
import '../core/loader.dart';
import '../core/models.dart';
import '../core/new_id.dart';
import '../theme.dart';
import '../widgets/controls.dart';
import '../widgets/photo_header.dart';
import '../widgets/secret_link.dart';

/// People from outside the lab, such as a buyer. Each gets a link of their own and scores one
/// table in a browser, without an account. They see nothing else.
class GuestsScreen extends StatefulWidget {
  const GuestsScreen({super.key, required this.lab, required this.sessionId});

  final Lab lab;
  final String sessionId;

  @override
  State<GuestsScreen> createState() => _GuestsScreenState();
}

class _GuestsScreenState extends State<GuestsScreen> {
  static const _longest = 60;

  final _name = TextEditingController();
  late final Loader<SessionDetail> _loader = widget.lab.detail(widget.sessionId);

  /// Kept while the answer may get lost, so sending again makes no second guest.
  String _guestId = newId();
  bool _isBusy = false;
  String? _problem;
  ({String name, String link})? _made;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  Future<void> _run(
    Future<({String? link, String? problem})> Function() ask,
    String name, {
    bool isNew = false,
  }) async {
    FocusScope.of(context).unfocus();
    setState(() {
      _isBusy = true;
      _problem = null;
      _made = null;
    });
    final (:link, :problem) = await ask();
    if (!mounted) return;
    setState(() {
      _isBusy = false;
      _problem = problem;
      if (link != null) {
        _made = (name: name, link: link);
        if (isNew) {
          _name.clear();
          _guestId = newId();
        }
      }
    });
  }

  Future<void> _add() async {
    final name = _name.text.trim();
    if (name.isEmpty) return setState(() => _problem = 'Write the name of the guest.');
    await _run(() => widget.lab.addGuest(widget.sessionId, _guestId, name), name, isNew: true);
  }

  Future<void> _remove(Cupper guest) => confirm(
    context,
    question: 'Take ${guest.name} off?',
    details: 'The link of ${guest.name} stops working.',
    action: 'Take off',
    run: () => widget.lab.removeGuest(widget.sessionId, guest.id),
  );

  @override
  Widget build(BuildContext context) => Scaffold(
    body: ListenableBuilder(
      listenable: _loader,
      builder: (context, _) {
        final guests = [
          for (final cupper in _loader.value?.cuppers ?? const <Cupper>[])
            if (cupper.isGuest) cupper,
        ];
        return ListView(
          padding: EdgeInsets.zero,
          children: [
            PhotoHeader(
              photo: 'table',
              focus: const Alignment(0, 0.36),
              title: 'Guests',
              lead: _loader.value?.name,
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
                      'Somebody from outside the lab, such as a buyer, can score this table '
                      'through a link of their own. They open it in a browser, need no account, '
                      'and see nothing else. Their scores count like any blind cupper\u2019s.',
                      style: quiet,
                    ),
                    const SizedBox(height: 20),
                    for (final guest in guests)
                      _Guest(
                        guest,
                        isBusy: _isBusy,
                        onRenew: () => _run(
                          () => widget.lab.renewGuest(widget.sessionId, guest.id),
                          guest.name,
                        ),
                        onRemove: guest.locked == 0 ? () => _remove(guest) : null,
                      ),
                    if (_made case final made?) ...[
                      const SizedBox(height: 20),
                      SecretLink(
                        key: ValueKey(made.link),
                        link: made.link,
                        to: made.name,
                        rules: 'It is not shown again, and a new link stops this one.',
                        message:
                            'You are invited to score the coffees of the Addis Exporter cupping '
                            'lab. Open this link in your browser: ${made.link}',
                      ),
                    ],
                    const SizedBox(height: 28),
                    Labelled(
                      'Name of the guest',
                      child: TextField(
                        controller: _name,
                        maxLength: _longest,
                        textCapitalization: TextCapitalization.words,
                        textInputAction: TextInputAction.done,
                        onSubmitted: (_) => _add(),
                      ),
                    ),
                    const SizedBox(height: 12),
                    if (_problem case final problem?) ...[
                      Notice(problem, isProblem: true),
                      const SizedBox(height: 16),
                    ],
                    GoldButton(
                      _isBusy ? 'Making the link\u2026' : 'Make a link',
                      onPressed: _isBusy ? null : _add,
                    ),
                  ],
                ),
              ),
            ),
          ],
        );
      },
    ),
  );
}

class _Guest extends StatelessWidget {
  const _Guest(this.guest, {required this.isBusy, required this.onRenew, this.onRemove});

  final Cupper guest;
  final bool isBusy;
  final VoidCallback onRenew;

  /// Null once the guest has locked a sheet.
  final VoidCallback? onRemove;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(vertical: 10),
    decoration: const BoxDecoration(
      border: Border(top: BorderSide(color: Palette.line)),
    ),
    child: Wrap(
      crossAxisAlignment: WrapCrossAlignment.center,
      spacing: 16,
      children: [
        Text(guest.name, style: bold),
        LinkButton('New link', onPressed: isBusy ? null : onRenew),
        if (onRemove != null) LinkButton('Take off', onPressed: isBusy ? null : onRemove),
      ],
    ),
  );
}
