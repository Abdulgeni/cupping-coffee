import 'package:flutter/material.dart';

import '../core/lab.dart';
import '../core/models.dart';
import '../core/words.dart';
import '../theme.dart';
import '../widgets/controls.dart';
import '../widgets/photo_header.dart';
import '../widgets/secret_link.dart';

/// A web page about one coffee for a buyer, who needs no account.
class BuyerScreen extends StatefulWidget {
  const BuyerScreen({
    super.key,
    required this.lab,
    required this.sessionId,
    required this.coffeeId,
    required this.coffee,
  });

  final Lab lab;
  final String sessionId;
  final String coffeeId;

  /// The name of the coffee.
  final String coffee;

  @override
  State<BuyerScreen> createState() => _BuyerScreenState();
}

class _BuyerScreenState extends State<BuyerScreen> {
  ShareState? _share;
  String? _link;
  String? _problem;
  bool _isBusy = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final (:share, :problem) = await widget.lab.shareState(widget.sessionId, widget.coffeeId);
    if (!mounted) return;
    setState(() {
      _share = share ?? _share;
      _problem = problem;
    });
  }

  Future<void> _make() async {
    setState(() {
      _isBusy = true;
      _problem = null;
      _link = null;
    });
    final (:link, :problem) = await widget.lab.makeShare(widget.sessionId, widget.coffeeId);
    if (link != null) await _load();
    if (!mounted) return;
    setState(() {
      _isBusy = false;
      _link = link;
      if (problem != null) _problem = problem;
    });
  }

  Future<void> _turnOff() async {
    final isDone = await confirm(
      context,
      question: 'Turn the link off?',
      details: 'Whoever has the link can no longer open the page.',
      action: 'Turn off',
      run: () => widget.lab.removeShare(widget.sessionId, widget.coffeeId),
    );
    if (!isDone || !mounted) return;
    setState(() => _link = null);
    await _load();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: ListView(
      padding: EdgeInsets.zero,
      children: [
        PhotoHeader(
          photo: 'spoons',
          focus: const Alignment(0, 0.2),
          title: 'For a buyer',
          lead: widget.coffee,
          leading: const HeaderBack(),
        ),
        SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(gap, 8, gap, 40),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: _body()),
          ),
        ),
      ],
    ),
  );

  List<Widget> _body() {
    final share = _share;
    if (share == null) {
      return [
        if (_problem case final problem?)
          Notice(problem, isProblem: true, action: 'Try again', onAction: _load)
        else
          const Skeleton(),
      ];
    }
    final expiresAt = share.expiresAt;
    return [
      const Text(
        'A link to a web page about this coffee, with the PDF report. It names no cupper and no '
        'other coffee, needs no account and works for 90 days.',
        style: quiet,
      ),
      if (!share.withScores) ...const [
        SizedBox(height: 12),
        Text(
          'The page shows no scores: the CVA form needs the consent of the SCA first.',
          style: quiet,
        ),
      ],
      const SizedBox(height: 20),
      if (_link case final link?) ...[
        SecretLink(
          key: ValueKey(link),
          link: link,
          to: 'your buyer',
          rules: 'It is not shown again, and a new link stops this one.',
          message: 'The Addis Exporter cupping report for ${widget.coffee}: $link',
        ),
        const SizedBox(height: 20),
      ] else if (expiresAt != null) ...[
        Text('${share.madeBy} made a link. It works until ${dateOf(expiresAt)}.'),
        const SizedBox(height: 4),
        const Text('A new link stops the old one.', style: quiet),
        const SizedBox(height: 16),
      ],
      if (_problem case final problem?) ...[
        Notice(problem, isProblem: true),
        const SizedBox(height: 16),
      ],
      GoldButton(
        _isBusy
            ? 'Making the link\u2026'
            : expiresAt == null
            ? 'Make a link'
            : 'Make a new link',
        onPressed: _isBusy ? null : _make,
      ),
      if (expiresAt != null) ...[
        const SizedBox(height: 4),
        LinkButton('Turn the link off', onPressed: _isBusy ? null : _turnOff),
      ],
    ];
  }
}
