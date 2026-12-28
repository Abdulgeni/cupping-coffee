import 'package:cupping_protocols/cupping_protocols.dart' show Flavors;
import 'package:flutter/material.dart' hide Step;

import '../app.dart';
import '../core/api.dart';
import '../core/home.dart';
import '../core/lab.dart';
import '../core/steps.dart';
import '../core/words.dart';
import '../theme.dart';
import '../widgets/bowl.dart';
import '../widgets/controls.dart';
import '../widgets/freshness.dart';
import '../widgets/photo_header.dart';
import '../widgets/rows.dart';
import '../widgets/brand.dart';
import 'lot.dart';
import 'lot_form.dart';
import 'new_session.dart';
import 'session.dart';

/// What waits for this person, how far the lots are, and what the lab found last.
class HomeScreen extends StatelessWidget {
  const HomeScreen({
    super.key,
    required this.lab,
    required this.show,
    required this.openLots,
    required this.openSessions,
  });

  final Lab lab;

  /// Opens a screen on top, and brings everything up to date after it.
  final Future<void> Function(Widget screen) show;
  final ValueChanged<Step> openLots;
  final VoidCallback openSessions;

  void _open(String sessionId) => show(SessionScreen(lab: lab, sessionId: sessionId));

  @override
  Widget build(BuildContext context) => RefreshIndicator(
    onRefresh: lab.refresh,
    child: ListenableBuilder(
      listenable: lab.home,
      builder: (context, _) {
        final home = lab.home.value;
        final failure = lab.home.failure;
        return ListView(
          padding: EdgeInsets.zero,
          physics: const AlwaysScrollableScrollPhysics(),
          children: [
            PhotoHeader(
              photo: 'table',
              title: '${greetingAt(DateTime.now())}, ${lab.member.name}',
              lead: dayOf(DateTime.now()),
              leading: const Padding(padding: EdgeInsets.symmetric(vertical: 6), child: Brand()),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(gap, 10, gap, 36),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Freshness(loader: lab.home, onRetry: lab.refresh),
                  if (home != null)
                    ..._all(home)
                  else if (failure != null)
                    Notice(
                      problem(failure),
                      isProblem: true,
                      action: 'Try again',
                      onAction: lab.refresh,
                    )
                  else ...const [Skeleton(height: 84), Skeleton(), Skeleton()],
                ],
              ),
            ),
          ],
        );
      },
    ),
  );

  List<Widget> _all(Home home) {
    final todos = home.todos(mayDecide: lab.member.isAdmin, now: DateTime.now());
    final steps = home.steps;
    final hasLots = steps != null && steps.values.any((count) => count > 0);
    return [
      if (hasLots) ...[
        _Way(steps, onTap: openLots),
        const SizedBox(height: 26),
      ] else if (steps != null) ...[
        Notice(
          'There are no lots in the store yet. Add one, and follow it from the beans to the '
          'decision.',
          action: 'Add a lot',
          onAction: () => show(LotFormScreen(lab: lab)),
        ),
        const SizedBox(height: 26),
      ],
      if (lab.member.maySetTable) ...[
        GoldButton(
          lab.hasDraft ? 'Go on setting the table' : 'New session',
          onPressed: () => show(NewSessionScreen(lab: lab)),
        ),
        const SizedBox(height: 32),
      ],
      const SectionTitle('Waiting for you'),
      if (todos.isEmpty) const _Calm('Nothing waits for you.'),
      for (final todo in todos) _todo(todo),
      const SizedBox(height: 32),
      SectionTitle('Open tables', end: LinkButton('All sessions', onPressed: openSessions)),
      if (home.tables.isEmpty)
        _Calm(
          lab.member.maySetTable
              ? 'No table is open. Set one, and the panel can start.'
              : 'No table is open. Your judge will add you to one.',
        ),
      for (final table in home.tables) SessionRow(table, onTap: () => _open(table.id)),
      if (home.latest.isNotEmpty) ...[
        const SizedBox(height: 32),
        const SectionTitle('Latest coffees'),
        const SizedBox(height: 6),
        _Latest(home.latest, onTap: _open),
      ],
    ];
  }

  Widget _todo(Todo todo) => switch (todo) {
    ToSwap(:final id, :final name) => LineRow(
      icon: Icons.swap_horiz_rounded,
      title: 'Put the codes on',
      text: '$name. Nobody can score before that.',
      onTap: () => _open(id),
    ),
    ToScore(:final id, :final name, :final left) => LineRow(
      icon: Icons.edit_outlined,
      title: 'Score ${plural(left, 'coffee')}',
      text: name,
      onTap: () => _open(id),
    ),
    ToOpen(:final id, :final name, :final count) => LineRow(
      icon: Icons.lock_open_rounded,
      title: '${plural(count, 'locked sheet')} to open again',
      text: name,
      onTap: () => _open(id),
    ),
    ToReveal(:final id, :final name) => LineRow(
      icon: Icons.visibility_outlined,
      title: 'Reveal the names',
      text: '$name. Every sheet is locked.',
      onTap: () => _open(id),
    ),
    ToDecideAbout(:final id, :final name, :final average) => LineRow(
      icon: Icons.approval_outlined,
      title: 'Decide about $name',
      text: 'Blind score ${average.toStringAsFixed(2)}',
      onTap: () => show(LotScreen(lab: lab, lotId: id, part: LotPart.decision)),
    ),
  };
}

class _Calm extends StatelessWidget {
  const _Calm(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(vertical: 18),
    decoration: const BoxDecoration(
      border: Border(top: BorderSide(color: Palette.line)),
    ),
    child: Text(text, style: quiet),
  );
}

/// How many lots wait for each step. They move from left to right, so the steps hang on a line.
class _Way extends StatelessWidget {
  const _Way(this.steps, {required this.onTap});

  final Map<Step, int> steps;
  final ValueChanged<Step> onTap;

  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      for (final MapEntry(key: step, value: count) in steps.entries)
        Expanded(
          child: Semantics(
            button: true,
            label: '${step.list}: ${plural(count, 'lot')}',
            excludeSemantics: true,
            onTap: () => onTap(step),
            child: InkWell(
              onTap: () => onTap(step),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const SizedBox(height: 6),
                  _line(step, count),
                  const SizedBox(height: 8),
                  FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Text(
                      '$count',
                      style: number(28, color: count == 0 ? Palette.muted : Palette.espresso),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.only(right: 4, bottom: 6),
                    child: Text(
                      step.list,
                      style: TextStyle(
                        fontSize: 13,
                        height: 1.2,
                        fontWeight: count == 0 ? null : FontWeight.w600,
                        color: count == 0 ? Palette.muted : null,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
    ],
  );

  Widget _line(Step step, int count) {
    final color = step == Step.done ? Palette.greenInk : Palette.goldDark;
    return Row(
      children: [
        Container(
          width: 12,
          height: 12,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: count > 0 || step == Step.done ? color : null,
            border: Border.all(color: color, width: 2),
          ),
        ),
        if (step != Step.done) Expanded(child: Container(height: 2, color: Palette.line)),
      ],
    );
  }
}

class _Latest extends StatelessWidget {
  const _Latest(this.coffees, {required this.onTap});

  final List<LatestCoffee> coffees;
  final ValueChanged<String> onTap;

  @override
  Widget build(BuildContext context) {
    final flavors = AppScope.of(context).flavors;
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      clipBehavior: Clip.none,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (final (index, coffee) in coffees.indexed)
            Semantics(
              button: true,
              child: InkWell(
                onTap: () => onTap(coffee.sessionId),
                child: Container(
                  width: 118,
                  margin: const EdgeInsets.only(right: 14),
                  child: Column(
                    children: [
                      Bowl(
                        code: '${index + 3}',
                        colors: flavors.colorsOf(coffee.notes.take(Flavors.maxNotes)),
                        size: 104,
                      ),
                      const SizedBox(height: 14),
                      Text(coffee.average.toStringAsFixed(2), style: number(23)),
                      const SizedBox(height: 4),
                      Text(coffee.identity.name, textAlign: TextAlign.center),
                      Text(
                        dateOf(coffee.revealedAt),
                        style: quiet.copyWith(fontSize: 13),
                        textAlign: TextAlign.center,
                      ),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
