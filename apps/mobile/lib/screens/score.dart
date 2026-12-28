import 'package:cupping_protocols/cupping_protocols.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../app.dart';
import '../core/description.dart';
import '../core/lab.dart';
import '../core/models.dart';
import '../core/sheet_saver.dart';
import '../core/sheet_state.dart';
import '../core/table_clock.dart';
import '../core/table_tools.dart';
import '../core/words.dart';
import '../theme.dart';
import '../widgets/bowl.dart';
import '../widgets/controls.dart';
import '../widgets/notes_picker.dart';
import '../widgets/photo_header.dart';
import '../widgets/sheet_editor.dart';
import '../widgets/table_ticker.dart';
import 'clock.dart';
import '../core/tables.dart';

const _saveWords = {
  SaveStatus.saved: 'Saved',
  SaveStatus.saving: 'Saving\u2026',
  SaveStatus.waiting: 'No connection. Kept on this phone.',
  SaveStatus.signedOut: 'You are signed out. Kept on this phone.',
  SaveStatus.stale: 'This sheet was changed on another device.',
  SaveStatus.closed: 'The scoring is closed.',
  SaveStatus.refused: 'This sheet could not be saved.',
};

class ScoreScreen extends StatefulWidget {
  const ScoreScreen({super.key, required this.lab, required this.session, this.coffeeId});

  final Lab lab;
  final SessionDetail session;
  final String? coffeeId;

  @override
  State<ScoreScreen> createState() => _ScoreScreenState();
}

class _ScoreScreenState extends State<ScoreScreen> {
  final _scroll = ScrollController();
  late SheetSaver _sheets = widget.lab.sheetsOf(widget.session);
  late String _coffeeId = _firstCoffee();
  bool _isHidden = false;

  /// The rating that is open, for each coffee where the person chose one.
  final Map<String, String> _active = {};

  Protocol get _protocol => widget.session.protocol;

  String _firstCoffee() {
    final ids = [for (final coffee in widget.session.coffees) coffee.id];
    if (ids.contains(widget.coffeeId)) return widget.coffeeId!;
    return ids.where((id) => !_isDone(id)).firstOrNull ??
        // A sheet that the host opened again is complete, but it is the one to correct.
        ids.where((id) => !_sheets[id].isLocked).firstOrNull ??
        ids.first;
  }

  @override
  void initState() {
    super.initState();
    TableTools.stayAwake();
    widget.lab.rememberPlace(widget.session.id, _coffeeId);
  }

  @override
  void dispose() {
    TableTools.maySleep();
    _scroll.dispose();
    super.dispose();
  }

  Score _scoreOf(String id) => scoreSheet(_protocol, _sheets[id].content.sheet);
  bool _isDone(String id) =>
      _sheets[id].isLocked ||
      _scoreOf(id) is CompleteScore && (_sheets[id].content.description?.missing ?? []).isEmpty;

  void _goTo(String id) {
    setState(() => _coffeeId = id);
    widget.lab.rememberPlace(widget.session.id, id);
    if (_scroll.hasClients) _scroll.jumpTo(0);
  }

  void _edit({Sheet? sheet, List<String>? notes, Description? description}) {
    final old = _sheets[_coffeeId].content;
    _sheets.change(_coffeeId, (
      sheet: sheet ?? old.sheet,
      notes: notes ?? old.notes,
      description: description ?? old.description,
    ));
  }

  void _describe(String section, Description description) {
    // It stays here, because the quality of this part comes next.
    _active[_coffeeId] = section;
    _edit(description: description);
  }

  void _rate(String section, double value, {required bool advance}) {
    HapticFeedback.selectionClick();
    final (:sheet, notes: _, :description) = _sheets[_coffeeId].content;
    final isNew = !sheet.ratings.containsKey(section);
    // It goes on by itself only when both answers about this part are there.
    final isHalf = description?.missing.contains(section) ?? false;
    final next = sheet.rate(section, value);
    _active[_coffeeId] = advance && isNew && !isHalf
        ? firstOpen(_protocol, next, description)
        : section;
    _edit(sheet: next);
  }

  Future<void> _lock() async {
    final count = widget.session.coffees.where((c) => !_sheets[c.id].isLocked).length;
    final isDone = await confirm(
      context,
      question: 'Lock all your sheets?',
      details:
          'This makes your scores for ${plural(count, 'coffee')} final. '
          'After this, only the host can open a sheet again.',
      action: 'Lock them',
      run: () => widget.lab.lockAll(widget.session.id, _sheets),
    );
    if (isDone && mounted) Navigator.pop(context);
  }

  Future<void> _reload() async {
    final messenger = ScaffoldMessenger.of(context);
    if (await widget.lab.reload(widget.session.id)) {
      final fresh = widget.lab.detail(widget.session.id).value;
      if (!mounted) return;
      if (fresh == null || fresh.isRevealed) return Navigator.pop(context);
      setState(() => _sheets = widget.lab.sheetsOf(fresh));
    } else {
      messenger.showSnackBar(
        const SnackBar(content: Text('The server did not answer. Try again in a moment.')),
      );
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: _sheets,
    builder: (context, _) {
      final entry = _sheets[_coffeeId];
      final (:sheet, :notes, :description) = entry.content;
      final active = _active[_coffeeId] ?? firstOpen(_protocol, sheet, description);
      final flavors = AppScope.of(context).flavors;
      final colors = flavors.colorsOf(notes);
      final code = widget.session.coffees.firstWhere((c) => c.id == _coffeeId).code;
      final isFrozen = entry.isLocked || entry.status.isDead;
      return Scaffold(
        body: SingleChildScrollView(
          controller: _scroll,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _Header(
                session: widget.session,
                code: code,
                coffeeId: _coffeeId,
                isDone: _isDone,
                onChoose: _goTo,
                bowl: Bowl(code: code, colors: colors, size: 116),
                guide: entry.isLocked ? null : _guide(),
              ),
              if (entry.isLocked)
                const Padding(
                  padding: EdgeInsets.fromLTRB(gap, 48, gap, 0),
                  child: Text(
                    'This sheet is locked. If something is wrong, go back and press \u201cFix a mistake\u201d.',
                    style: bold,
                  ),
                ),
              if (entry.status.isDead)
                Padding(
                  padding: const EdgeInsets.fromLTRB(gap, 48, gap, 0),
                  child: Notice(
                    _saveWords[entry.status]!,
                    isProblem: true,
                    action: 'Load the newest version',
                    onAction: _reload,
                  ),
                ),
              Padding(
                padding: const EdgeInsets.only(top: 48),
                child: Frozen(
                  isFrozen: isFrozen,
                  child: SheetEditor(
                    protocol: _protocol,
                    sheet: sheet,
                    active: active,
                    description: description,
                    onDescribe: (description) => _describe(active, description),
                    onSelect: (id) => setState(() => _active[_coffeeId] = id),
                    onRate: _rate,
                    onChange: (sheet) => _edit(sheet: sheet),
                  ),
                ),
              ),
              Frozen(
                isFrozen: isFrozen,
                child: NotesPicker(
                  key: ValueKey(_coffeeId),
                  flavors: flavors,
                  chosen: notes,
                  onChange: (notes) => _edit(notes: notes),
                  bowl: Bowl(code: code, colors: colors, size: 200),
                ),
              ),
            ],
          ),
        ),
        bottomNavigationBar: _footer(entry),
      );
    },
  );

  /// What to do with this coffee now, and the way to the clock.
  Widget _guide() => TableTicker(
    lab: widget.lab,
    sessionId: widget.session.id,
    builder: (context, table) {
      final (:text, :isDue) = guide(table.recipe, table.bowls, _coffeeId, table.now);
      return _Guide(
        text,
        isDue: isDue,
        onTap: () => Navigator.push(
          context,
          MaterialPageRoute<void>(
            builder: (_) => ClockScreen(lab: widget.lab, sessionId: widget.session.id),
          ),
        ),
      );
    },
  );

  Widget _footer(Entry entry) {
    final next = widget.session.coffees.where((c) => !_isDone(c.id)).firstOrNull;
    final isAllLocked = widget.session.coffees.every((c) => _sheets[c.id].isLocked);
    final score = _scoreOf(_coffeeId);
    final total = switch (score) {
      _ when entry.isLocked => entry.total!.toStringAsFixed(2),
      CompleteScore(:final total) => total.toStringAsFixed(2),
      IncompleteScore() => '\u2013',
    };
    return _Footer(
      score: _isHidden ? '\u2022\u2022\u2022' : total,
      hint: _hint(entry, score),
      isHidden: _isHidden,
      onHide: () => setState(() => _isHidden = !_isHidden),
      button: next != null
          ? GoldButton('Next coffee', onPressed: _isDone(_coffeeId) ? () => _goTo(next.id) : null)
          : GoldButton('Lock my sheets', onPressed: isAllLocked ? null : _lock),
    );
  }

  String _hint(Entry entry, Score score) {
    if (entry.isLocked) return 'Locked';
    if (entry.status != SaveStatus.saved && entry.status != SaveStatus.saving) {
      return _saveWords[entry.status]!;
    }
    final strengths = entry.content.description?.missing.length ?? 0;
    return switch (score) {
      CompleteScore() when strengths > 0 =>
        'Say how strong ${plural(strengths, 'part')} ${strengths == 1 ? 'is' : 'are'}',
      CompleteScore() => _saveWords[entry.status]!,
      IncompleteScore(:final missing) => switch (missing.where((m) => m != 'defectType').length) {
        0 => 'Choose the kind of defect',
        final open => '$open left to rate',
      },
    };
  }
}

/// Can be read but not changed.
class Frozen extends StatelessWidget {
  const Frozen({super.key, required this.isFrozen, required this.child});

  final bool isFrozen;
  final Widget child;

  @override
  Widget build(BuildContext context) => AbsorbPointer(
    absorbing: isFrozen,
    child: Opacity(opacity: isFrozen ? 0.6 : 1, child: child),
  );
}

class _Header extends StatelessWidget {
  const _Header({
    required this.session,
    required this.code,
    required this.coffeeId,
    required this.isDone,
    required this.onChoose,
    required this.bowl,
    required this.guide,
  });

  final SessionDetail session;
  final String code;
  final String coffeeId;
  final bool Function(String id) isDone;
  final void Function(String id) onChoose;
  final Widget bowl;
  final Widget? guide;

  @override
  Widget build(BuildContext context) => AnnotatedRegion(
    value: SystemUiOverlayStyle.light,
    child: Stack(
      clipBehavior: Clip.none,
      children: [
        Positioned.fill(
          child: DecoratedBox(
            decoration: const BoxDecoration(
              color: Palette.espresso,
              border: Border(bottom: BorderSide(color: Palette.gold, width: 6)),
            ),
            child: Opacity(
              opacity: 0.42,
              child: ShaderMask(
                blendMode: BlendMode.dstIn,
                shaderCallback: (box) => const LinearGradient(
                  colors: [Colors.transparent, Colors.black],
                  stops: [0, 0.6],
                ).createShader(box),
                child: const Padding(padding: EdgeInsets.only(bottom: 6), child: Photo('spoons')),
              ),
            ),
          ),
        ),
        SafeArea(
          bottom: false,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Padding(padding: EdgeInsets.fromLTRB(gap, 4, gap, 4), child: HeaderBack()),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: gap),
                child: Row(
                  children: [
                    for (final coffee in session.coffees)
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: _CodeTab(
                          coffee.code,
                          isChosen: coffee.id == coffeeId,
                          isDone: isDone(coffee.id),
                          onTap: () => onChoose(coffee.id),
                        ),
                      ),
                  ],
                ),
              ),
              Padding(
                // The bowl stands on the right.
                padding: const EdgeInsets.fromLTRB(gap, 24, gap + 128, 32),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Text(code, style: number(48, color: Colors.white)),
                    ),
                    const SizedBox(height: 6),
                    Text(switch (session.coffees.firstWhere((c) => c.id == coffeeId).identity) {
                      // At an open table the names are no secret.
                      final identity? when session.kind == TableKind.open => identity.name,
                      _ => session.name,
                    }, style: const TextStyle(color: Palette.onDark)),
                    ?guide,
                  ],
                ),
              ),
            ],
          ),
        ),
        Positioned(right: gap, bottom: -30, child: bowl),
      ],
    ),
  );
}

class _Guide extends StatelessWidget {
  const _Guide(this.text, {required this.isDue, required this.onTap});

  final String text;

  /// A crust has to be broken now.
  final bool isDue;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 14),
    child: Semantics(
      button: true,
      hint: 'Opens the table clock',
      child: Material(
        color: isDue ? Palette.goldLight : const Color(0xb81b100a),
        shape: StadiumBorder(side: BorderSide(color: isDue ? Palette.goldLight : Palette.gold)),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 48),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
              child: Center(
                widthFactor: 1,
                heightFactor: 1,
                child: Text(
                  text,
                  style: bold.copyWith(
                    color: isDue ? Palette.espresso : Colors.white,
                    fontFeatures: const [FontFeature.tabularFigures()],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

class _CodeTab extends StatelessWidget {
  const _CodeTab(this.code, {required this.isChosen, required this.isDone, required this.onTap});

  final String code;
  final bool isChosen;
  final bool isDone;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final color = isChosen ? Palette.espresso : Colors.white;
    return Semantics(
      button: true,
      selected: isChosen,
      label: isDone ? '$code, scored' : code,
      excludeSemantics: true,
      child: Material(
        color: isChosen ? Palette.goldLight : const Color(0xeb472c1b),
        shape: const StadiumBorder(),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minWidth: 78, minHeight: 48),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(code, style: bold.copyWith(color: color)),
                  if (isDone) ...[
                    const SizedBox(width: 6),
                    Icon(Icons.check_rounded, size: 18, color: color),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _Footer extends StatelessWidget {
  const _Footer({
    required this.score,
    required this.hint,
    required this.isHidden,
    required this.onHide,
    required this.button,
  });

  final String score;
  final String hint;
  final bool isHidden;
  final VoidCallback onHide;
  final Widget button;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: const BoxDecoration(
      color: Palette.porcelain,
      border: Border(top: BorderSide(color: Palette.line)),
    ),
    child: SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(gap, 10, gap, 10),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    children: [
                      Flexible(
                        child: FittedBox(
                          fit: BoxFit.scaleDown,
                          child: Text(score, style: number(34)),
                        ),
                      ),
                      IconButton(
                        tooltip: isHidden ? 'Show the score' : 'Hide the score',
                        color: Palette.muted,
                        icon: Icon(
                          isHidden ? Icons.visibility_outlined : Icons.visibility_off_outlined,
                        ),
                        onPressed: onHide,
                      ),
                    ],
                  ),
                  Semantics(
                    liveRegion: true,
                    child: Text(hint, style: quiet.copyWith(height: 1.25)),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 12),
            Flexible(
              child: Align(alignment: Alignment.centerRight, heightFactor: 1, child: button),
            ),
          ],
        ),
      ),
    ),
  );
}
