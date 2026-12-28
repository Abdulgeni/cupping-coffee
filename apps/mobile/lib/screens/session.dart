import 'dart:async';

import 'package:flutter/material.dart';

import '../core/api.dart';
import '../core/lab.dart';
import '../core/loader.dart';
import '../core/models.dart';
import '../core/recipe.dart';
import '../core/roast.dart';
import '../core/words.dart';
import '../theme.dart';
import '../widgets/controls.dart';
import '../widgets/freshness.dart';
import '../widgets/rows.dart';
import '../widgets/photo_header.dart';
import '../widgets/share_pdf.dart';
import 'ask_correction.dart';
import 'buyer.dart';
import 'clock.dart';
import 'guests.dart';
import 'leave_out.dart';
import 'lot.dart';
import 'results.dart';
import 'score.dart';
import '../core/tables.dart';
import '../widgets/tags.dart';

/// One session: the table while people score, and the results after the reveal.
class SessionScreen extends StatefulWidget {
  const SessionScreen({super.key, required this.lab, required this.sessionId, this.scoreCoffeeId});

  final Lab lab;
  final String sessionId;

  /// Opens the scoring at this coffee straight away.
  final String? scoreCoffeeId;

  @override
  State<SessionScreen> createState() => _SessionScreenState();
}

class _SessionScreenState extends State<SessionScreen> {
  static const _every = Duration(seconds: 5);

  late final Loader<SessionDetail> _loader = widget.lab.detail(widget.sessionId);
  Loader<Results>? _results;
  late final Timer _timer;

  @override
  void initState() {
    super.initState();
    _loader
      ..addListener(_follow)
      ..load();
    _timer = Timer.periodic(_every, (_) => _look());
    _follow();
    if (widget.scoreCoffeeId case final coffeeId?) {
      WidgetsBinding.instance.addPostFrameCallback((_) async {
        // After a scan this phone may see the session for the first time.
        if (_loader.value == null) await _loader.load();
        await _score(coffeeId);
      });
    }
  }

  @override
  void dispose() {
    _timer.cancel();
    _loader.removeListener(_follow);
    _results?.dispose();
    super.dispose();
  }

  /// Only while somebody is looking at this screen, and something can still change.
  void _look() {
    final isVisible =
        WidgetsBinding.instance.lifecycleState != AppLifecycleState.paused &&
        (ModalRoute.of(context)?.isCurrent ?? false);
    if (isVisible && _loader.value?.isRevealed != true) _loader.load();
  }

  void _follow() {
    if (_loader.value?.isRevealed != true || _results != null) return;
    _results = widget.lab.results(widget.sessionId)..load();
    if (mounted) setState(() {});
  }

  Future<void> _score([String? coffeeId]) async {
    final session = _loader.value;
    if (!mounted || session == null || session.isRevealed || session.mySheets == null) {
      return widget.lab.forgetPlace();
    }
    await Navigator.push(
      context,
      MaterialPageRoute<void>(
        builder: (_) => ScoreScreen(lab: widget.lab, session: session, coffeeId: coffeeId),
      ),
    );
    widget.lab.forgetPlace();
    if (mounted) await _loader.load();
  }

  Future<void> _retry() async {
    await _loader.load();
    await _results?.load();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: RefreshIndicator(
      onRefresh: _retry,
      child: ListenableBuilder(
        listenable: Listenable.merge([_loader, _results]),
        builder: (context, _) {
          final session = _loader.value;
          final isRevealed = session?.isRevealed ?? false;
          return ListView(
            padding: EdgeInsets.zero,
            physics: const AlwaysScrollableScrollPhysics(),
            children: [
              PhotoHeader(
                photo: isRevealed ? 'lab' : 'table',
                focus: isRevealed ? const Alignment(0, 0.48) : const Alignment(0, 0.36),
                title: session?.name ?? (_loader.isMissing ? 'Not here' : 'Loading\u2026'),
                lead: session == null
                    ? null
                    : [
                        [
                          session.kind.title,
                          ?session.category,
                          session.protocol.name,
                          plural(session.coffees.length, 'coffee'),
                        ].join(', '),
                        if (!isRevealed && session.heldAt != null)
                          'Planned for ${plannedFor(session.heldAt!)}',
                        if (isRevealed) ?session.recipe?.toString(),
                      ].join('. '),
                leading: const HeaderBack(),
              ),
              ..._body(session),
            ],
          );
        },
      ),
    ),
  );

  List<Widget> _body(SessionDetail? session) {
    Widget padded(List<Widget> children) => Padding(
      padding: const EdgeInsets.fromLTRB(gap, 8, gap, 40),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children),
    );
    if (session == null) {
      final failure = _loader.failure;
      return [
        padded([
          if (failure == null) ...const [Skeleton(), Skeleton()],
          if (failure == 404)
            const Notice('This session was deleted, or you are not part of it.')
          else if (failure != null)
            Notice(
              'This session is not on your phone yet. ${problem(failure)}',
              isProblem: true,
              action: 'Try again',
              onAction: _retry,
            ),
        ]),
      ];
    }
    if (session.isRevealed) {
      return switch (_results?.value) {
        final results? => [
          ResultsView(
            results,
            table: session.coffees,
            onReport: (coffeeId) => widget.lab.report(session.id, coffeeId),
            onLot: widget.lab.member.maySetTable ? _openLot : null,
            onLeaveOut: session.isHost ? _leaveOut : null,
            onShare: widget.lab.member.maySetTable ? _share : null,
          ),
        ],
        null => [
          padded([
            if (_results?.failure case final failure?)
              Notice(problem(failure), isProblem: true, action: 'Try again', onAction: _retry)
            else
              const Skeleton(height: 280),
          ]),
        ],
      };
    }
    return [
      padded([
        Freshness(loader: _loader, onRetry: _retry),
        _Table(
          session,
          onScore: _score,
          onReveal: _reveal,
          onDelete: _delete,
          onCards: () => widget.lab.cards(session.id),
          onOpenSheet: _openSheet,
          onAsk: _ask,
          onTakeBack: _takeBack,
          onClock: _clock,
          onSwapped: () => widget.lab.swapped(session.id),
          onLeaveOut: _leaveOut,
          onGuests: _guests,
        ),
      ]),
    ];
  }

  Future<void> _share(String coffeeId, String coffee) => Navigator.push(
    context,
    MaterialPageRoute<void>(
      builder: (_) => BuyerScreen(
        lab: widget.lab,
        sessionId: widget.sessionId,
        coffeeId: coffeeId,
        coffee: coffee,
      ),
    ),
  );

  Future<void> _guests() => Navigator.push(
    context,
    MaterialPageRoute<void>(
      builder: (_) => GuestsScreen(lab: widget.lab, sessionId: widget.sessionId),
    ),
  );

  /// Leaves a cupper out with a reason, or counts them again. Also after the reveal.
  Future<void> _leaveOut(String cupperId, String name, {required bool isOut}) async {
    final isDone = isOut
        ? await confirm(
            context,
            question: 'Count $name again?',
            details: 'The scores of $name go back into every average.',
            action: 'Count again',
            run: () => widget.lab.leaveOut(widget.sessionId, cupperId, null),
          )
        : await Navigator.push<bool>(
                context,
                MaterialPageRoute(
                  builder: (_) => LeaveOutScreen(
                    lab: widget.lab,
                    sessionId: widget.sessionId,
                    cupperId: cupperId,
                    name: name,
                  ),
                ),
              ) ??
              false;
    if (isDone && mounted) await _results?.load();
  }

  Future<void> _clock() => Navigator.push(
    context,
    MaterialPageRoute<void>(
      builder: (_) => ClockScreen(lab: widget.lab, sessionId: widget.sessionId),
    ),
  );

  void _openLot(String lotId) => Navigator.push(
    context,
    MaterialPageRoute<void>(
      builder: (_) => LotScreen(lab: widget.lab, lotId: lotId),
    ),
  );

  Future<void> _ask() => Navigator.push(
    context,
    MaterialPageRoute<void>(
      builder: (_) => AskCorrectionScreen(lab: widget.lab, session: _loader.value!),
    ),
  );

  Future<void> _takeBack(String coffeeId) async {
    final messenger = ScaffoldMessenger.of(context);
    final problem = await widget.lab.takeBackCorrection(widget.sessionId, coffeeId);
    if (problem != null) messenger.showSnackBar(SnackBar(content: Text(problem)));
  }

  Future<void> _openSheet(Cupper cupper, Ask ask) => confirm(
    context,
    question: 'Open ${_loader.value!.codeOf(ask.coffeeId)} for ${cupper.name}?',
    details:
        '${cupper.name} can change this sheet, and has to lock it again before the reveal. '
        'The results will show the score before and after.',
    action: 'Open it',
    run: () => widget.lab.openSheet(widget.sessionId, ask.id),
  );

  Future<void> _delete() async {
    final isDone = await confirm(
      context,
      question: 'Delete this session?',
      details: 'The codes, names and unfinished sheets will be gone. This cannot be undone.',
      action: 'Delete it',
      run: () => widget.lab.deleteSession(widget.sessionId),
    );
    if (isDone && mounted) Navigator.pop(context);
  }

  Future<void> _reveal() async {
    final session = _loader.value!;
    final isOpen = session.kind == TableKind.open;
    final open = [
      for (final cupper in session.cuppers)
        if (cupper.locked < session.coffees.length) cupper.name,
    ];
    final waiting = [
      for (final cupper in session.cuppers)
        if (cupper.asks.isNotEmpty) cupper.name,
    ];
    await confirm(
      context,
      question: isOpen ? 'Finish the table?' : 'Reveal the coffees?',
      details: [
        isOpen
            ? 'Everyone will see the results, and no score can change after this.'
            : 'Everyone will see the names, and no score can change after this.',
        if (open.isNotEmpty)
          'Not finished: ${open.join(', ')}. Their open sheets will be left out.',
        if (waiting.isNotEmpty)
          'Still wants to fix a mistake: ${waiting.join(', ')}. After this it is too late.',
      ].join('\n\n'),
      action: isOpen ? 'Finish it' : 'Reveal now',
      run: () => widget.lab.reveal(session.id),
    );
  }
}

class _Table extends StatelessWidget {
  const _Table(
    this.session, {
    required this.onScore,
    required this.onReveal,
    required this.onDelete,
    required this.onCards,
    required this.onOpenSheet,
    required this.onAsk,
    required this.onTakeBack,
    required this.onClock,
    required this.onSwapped,
    required this.onLeaveOut,
    required this.onGuests,
  });

  final Future<String?> Function() onSwapped;
  final LeaveOutAction onLeaveOut;
  final VoidCallback onGuests;
  final SessionDetail session;
  final VoidCallback onScore;
  final VoidCallback onReveal;
  final VoidCallback onDelete;
  final LoadPdf onCards;
  final void Function(Cupper cupper, Ask ask) onOpenSheet;
  final VoidCallback onAsk;
  final void Function(String coffeeId) onTakeBack;
  final VoidCallback onClock;

  @override
  Widget build(BuildContext context) {
    final total = session.coffees.length;
    final left = session.mySheets?.where((sheet) => sheet.total == null).length;
    final hasLocked = session.cuppers.any((cupper) => cupper.locked > 0);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Tags(session, onSwapped: onSwapped),
        Semantics(header: true, child: Text('On the table', style: title(26))),
        const SizedBox(height: 6),
        Text(switch (session.kind) {
          TableKind.open => 'Everybody sees the names, so these scores do not count for a lot.',
          TableKind.doubleBlind => 'Nobody knows which name has which code until the reveal.',
          TableKind.blind when session.isHost =>
            'Put each code beside its bowls. Only you can see the names.',
          TableKind.blind => 'The names stay hidden until the reveal.',
        }, style: quiet),
        const SizedBox(height: 20),
        _Codes(session.coffees),
        if (session.isHost || (session.helper?.isMe ?? false))
          Align(
            alignment: Alignment.centerLeft,
            child: SharePdf(
              'Share the table cards',
              busy: 'Drawing the cards\u2026',
              name: pdfName(session.name, 'cards'),
              load: onCards,
            ),
          ),
        if (session.recipe case final recipe?) ...[
          const SizedBox(height: 24),
          _ClockCard(session, recipe, onOpen: onClock),
        ],
        const SizedBox(height: 36),
        Semantics(header: true, child: Text('The panel', style: title(26))),
        const SizedBox(height: 12),
        for (final cupper in session.cuppers) ...[
          _Progress(
            cupper,
            total,
            onLeaveOut: session.isHost
                ? () => onLeaveOut(cupper.id, cupper.name, isOut: cupper.leftOut != null)
                : null,
          ),
          for (final ask in cupper.asks)
            Padding(
              padding: const EdgeInsets.only(bottom: 14),
              child: Notice(
                '${cupper.name} wants to change ${session.codeOf(ask.coffeeId)}: '
                '\u201c${ask.reason}\u201d',
                action: 'Open the sheet',
                onAction: () => onOpenSheet(cupper, ask),
              ),
            ),
        ],
        const SizedBox(height: 20),
        if (left != null && left > 0)
          GoldButton(
            left == total ? 'Score the coffees' : 'Score ${plural(left, 'coffee')}',
            onPressed: onScore,
          ),
        if (left == 0 && !session.isHost)
          const Notice('Your sheets are locked. The results appear here at the reveal.'),
        ..._corrections(),
        if (session.isHost) ...[
          const SizedBox(height: 12),
          OutlineButton(
            session.kind == TableKind.open ? 'Finish the table' : 'Reveal the coffees',
            onPressed: hasLocked ? onReveal : null,
          ),
          if (!hasLocked) LinkButton('Delete this session', onPressed: onDelete),
          const SizedBox(height: 24),
          LineRow(
            icon: Icons.person_add_alt_1_rounded,
            title: 'Guests',
            text: switch (session.cuppers.where((cupper) => cupper.isGuest).length) {
              0 => 'A buyer or another guest can score through a link of their own.',
              final count => '${plural(count, 'guest')} at this table. Make or renew a link.',
            },
            onTap: onGuests,
          ),
        ],
      ],
    );
  }

  /// What this person asked to change, and the way to ask.
  List<Widget> _corrections() {
    final mine = session.mySheets ?? const <MySheet>[];
    return [
      for (final MySheet(:coffeeId, :correction) in mine)
        if (correction != null)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: switch (correction) {
              CorrectionState.asked => Notice(
                'You asked to change ${session.codeOf(coffeeId)}. The host has to open it.',
                action: 'Take it back',
                onAction: () => onTakeBack(coffeeId),
              ),
              CorrectionState.opened => Notice(
                '${session.codeOf(coffeeId)} is open again. Correct it and lock it, '
                'or it will not count.',
              ),
            },
          ),
      if (mine.any((sheet) => sheet.total != null && sheet.correction == null))
        LinkButton('Fix a mistake', onPressed: onAsk),
    ];
  }
}

/// What to prepare, and the way to the clock.
class _ClockCard extends StatelessWidget {
  const _ClockCard(this.session, this.recipe, {required this.onOpen});

  final SessionDetail session;
  final Recipe recipe;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final cups = session.protocol.cups;
    final bowls = session.coffees.length * cups;
    final poured = session.coffees.where((coffee) => coffee.pouredAt != null).length;
    return Container(
      padding: const EdgeInsets.all(22),
      decoration: BoxDecoration(color: Palette.espresso, borderRadius: BorderRadius.circular(12)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Semantics(
            header: true,
            child: Text('Table clock', style: title(28, color: Colors.white)),
          ),
          const SizedBox(height: 10),
          Text(
            poured == 0
                ? 'Prepare ${plural(bowls, 'bowl')}, $cups for each coffee. Each takes $recipe. '
                      'You need ${showLiters(bowls * recipe.milliliters)} liters of water.'
                : 'The water is in $poured of ${plural(session.coffees.length, 'coffee')}.',
            style: const TextStyle(color: Palette.onDark),
          ),
          const SizedBox(height: 20),
          GoldButton('Open the clock', onPressed: onOpen),
        ],
      ),
    );
  }
}

/// Two cards next to each other, as high as the higher one.
class _Codes extends StatelessWidget {
  const _Codes(this.coffees);

  final List<Coffee> coffees;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      for (var i = 0; i < coffees.length; i += 2)
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(child: _CodeCard(coffees[i])),
                const SizedBox(width: 12),
                Expanded(
                  child: i + 1 < coffees.length ? _CodeCard(coffees[i + 1]) : const SizedBox(),
                ),
              ],
            ),
          ),
        ),
    ],
  );
}

class _CodeCard extends StatelessWidget {
  const _CodeCard(this.coffee);

  final Coffee coffee;

  @override
  Widget build(BuildContext context) => Container(
    constraints: const BoxConstraints(minHeight: 124),
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(color: Palette.crema, borderRadius: BorderRadius.circular(12)),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        FittedBox(
          fit: BoxFit.scaleDown,
          child: Text(coffee.code, style: number(42)),
        ),
        if (coffee.identity case final identity?) ...[
          const SizedBox(height: 6),
          Text(identity.name, style: bold),
          Text(describeCoffee(identity), style: quiet.copyWith(fontSize: 15)),
        ],
        ?_warning(),
      ],
    ),
  );

  /// For the host, until the water is in: a sample that is not ready.
  Widget? _warning() {
    final roast = coffee.roast;
    if (roast == null || coffee.pouredAt != null) return null;
    final (:state, title: words, text: _) = roast.judge(DateTime.now());
    if (state == SampleState.ready) return null;
    return Padding(
      padding: const EdgeInsets.only(top: 6),
      child: Text('$words.', style: const TextStyle(color: Palette.defect)),
    );
  }
}

class _Progress extends StatelessWidget {
  const _Progress(this.cupper, this.total, {this.onLeaveOut});

  final Cupper cupper;
  final int total;

  /// Only for the host.
  final VoidCallback? onLeaveOut;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(vertical: 14),
    decoration: const BoxDecoration(
      border: Border(top: BorderSide(color: Palette.line)),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Wrap(
          alignment: WrapAlignment.spaceBetween,
          spacing: 16,
          children: [
            Wrap(
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 8,
              children: [
                Text(cupper.name, style: bold),
                if (cupper.isGuest) const GuestMark(),
              ],
            ),
            Text(
              cupper.locked == total ? 'Done' : '${cupper.locked} of $total locked',
              style: quiet,
            ),
          ],
        ),
        const SizedBox(height: 10),
        ExcludeSemantics(
          child: LinearProgressIndicator(
            value: cupper.locked / total,
            minHeight: 8,
            borderRadius: BorderRadius.circular(4),
            color: Palette.goldDark,
            backgroundColor: const Color(0xffecdcc4),
          ),
        ),
        if (cupper.leftOut case (:final reason, :final by)?) ...[
          const SizedBox(height: 8),
          Text('Left out by $by: $reason', style: quiet.copyWith(fontStyle: FontStyle.italic)),
        ],
        if (onLeaveOut case final leaveOut?)
          Align(
            alignment: Alignment.centerLeft,
            child: LinkButton(
              cupper.leftOut == null ? 'Leave out' : 'Count again',
              onPressed: leaveOut,
            ),
          ),
      ],
    ),
  );
}
