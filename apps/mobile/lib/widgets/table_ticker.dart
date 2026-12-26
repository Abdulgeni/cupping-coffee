import 'dart:async';

import 'package:flutter/material.dart';

import '../core/lab.dart';
import '../core/models.dart';
import '../core/recipe.dart';
import '../core/table_clock.dart';

typedef TableNow = ({SessionDetail session, Recipe recipe, List<Bowls> bowls, DateTime now});

/// Draws a part of a screen again while the clock of a table runs, and asks the server what
/// the others at the table did. Nothing for a session from before the recipes.
class TableTicker extends StatefulWidget {
  const TableTicker({super.key, required this.lab, required this.sessionId, required this.builder});

  final Lab lab;
  final String sessionId;
  final Widget Function(BuildContext context, TableNow table) builder;

  @override
  State<TableTicker> createState() => _TableTickerState();
}

class _TableTickerState extends State<TableTicker> {
  static const _every = Duration(milliseconds: 500);
  static const _ticksToLook = 10;

  late final _loader = widget.lab.detail(widget.sessionId);
  late final Timer _timer;
  int _ticks = 0;

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(_every, (_) => _tick());
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  /// Only while somebody is looking at this screen.
  void _tick() {
    final isVisible =
        WidgetsBinding.instance.lifecycleState != AppLifecycleState.paused &&
        (ModalRoute.of(context)?.isCurrent ?? false);
    if (!isVisible || _loader.value?.recipe == null) return;
    setState(() {});
    if (++_ticks % _ticksToLook != 0) return;
    final pours = widget.lab.pours;
    if (pours.hasWaiting) {
      pours.send();
    } else {
      _loader.load();
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([_loader, widget.lab.pours]),
    builder: (context, _) {
      final session = _loader.value;
      final recipe = session?.recipe;
      if (session == null || recipe == null) return const SizedBox.shrink();
      return widget.builder(context, (
        session: session,
        recipe: recipe,
        bowls: widget.lab.pours.table(session),
        now: widget.lab.api.serverNow,
      ));
    },
  );
}
