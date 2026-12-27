import 'package:cupping_protocols/cupping_protocols.dart' show Flavors;
import 'package:flutter/material.dart';

import '../app.dart';
import '../core/api.dart';
import '../core/decision.dart';
import '../core/lab.dart';
import '../core/loader.dart';
import '../core/lot.dart';
import '../core/lots.dart';
import '../core/words.dart';
import '../theme.dart';
import '../widgets/bowl.dart';
import '../widgets/choices.dart';
import '../widgets/controls.dart';
import '../widgets/decision_card.dart';
import '../widgets/freshness.dart';
import '../widgets/photo_header.dart';
import 'lot.dart';
import 'lot_form.dart';

/// The coffee lots. It also works as a list to choose one lot from.
class LotsScreen extends StatefulWidget {
  const LotsScreen({super.key, required this.lab, this.isChoosing = false});

  final Lab lab;

  /// Gives the chosen [Lot] back to the screen before this one.
  final bool isChoosing;

  @override
  State<LotsScreen> createState() => _LotsScreenState();
}

class _LotsScreenState extends State<LotsScreen> {
  final _find = TextEditingController();
  bool _isAway = false;

  Lots get _lots => widget.lab.lots;
  Loader<LotPage> get _loader => _isAway ? _lots.putAway : _lots.inStore;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _find.dispose();
    super.dispose();
  }

  Future<void> _load() => _isAway ? _lots.putAway.load() : _lots.load();

  void _show({required bool isAway}) {
    setState(() => _isAway = isAway);
    _load();
  }

  Future<void> _add() async {
    final id = await Navigator.push(
      context,
      MaterialPageRoute<String>(builder: (_) => LotFormScreen(lab: widget.lab)),
    );
    if (id == null || !mounted) return;
    final lot = _lots.find(id);
    if (widget.isChoosing && lot != null) return Navigator.pop(context, lot);
    await _open(id);
  }

  Future<void> _open(String id) => Navigator.push(
    context,
    MaterialPageRoute<void>(
      builder: (_) => LotScreen(lab: widget.lab, lotId: id),
    ),
  );

  @override
  Widget build(BuildContext context) => Scaffold(
    body: RefreshIndicator(
      onRefresh: _load,
      child: ListenableBuilder(
        listenable: Listenable.merge([_lots, _lots.inStore, _lots.putAway, _find]),
        builder: (context, _) {
          final items = (_isAway ? _loader.value?.items ?? const <LotSummary>[] : _lots.all)
              .where((item) => item.lot.matches(_find.text))
              .toList();
          return ListView(
            padding: EdgeInsets.zero,
            physics: const AlwaysScrollableScrollPhysics(),
            children: [
              PhotoHeader(
                photo: 'lots',
                focus: const Alignment(0, 0.3),
                title: widget.isChoosing ? 'Choose a lot' : 'Coffee lots',
                leading: const HeaderBack(),
              ),
              SafeArea(
                top: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(gap, 8, gap, 40),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (widget.isChoosing)
                        OutlineButton('Add a lot', onPressed: _add)
                      else
                        GoldButton('Add a lot', onPressed: _add),
                      const SizedBox(height: 20),
                      TextField(
                        controller: _find,
                        textInputAction: TextInputAction.search,
                        decoration: const InputDecoration(
                          hintText: 'Name, region or station',
                          prefixIcon: Icon(Icons.search_rounded, semanticLabel: 'Find a lot'),
                        ),
                      ),
                      const SizedBox(height: 14),
                      if (!widget.isChoosing) _tabs(),
                      const SizedBox(height: 14),
                      if (!_isAway && _lots.hasWaiting) _waiting(),
                      Freshness(loader: _loader, onRetry: _load),
                      ..._list(items),
                    ],
                  ),
                ),
              ),
            ],
          );
        },
      ),
    ),
  );

  Widget _tabs() => Wrap(
    spacing: 8,
    runSpacing: 8,
    children: [
      for (final (isAway, words) in const [(false, 'In the store'), (true, 'Put away')])
        Choice(
          isChosen: _isAway == isAway,
          onTap: () => _show(isAway: isAway),
          color: _isAway == isAway ? Palette.chosen : Palette.crema,
          radius: 24,
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
          child: Text(words, style: _isAway == isAway ? bold : null),
        ),
    ],
  );

  Widget _waiting() => Padding(
    padding: const EdgeInsets.only(bottom: 16),
    child: Notice(
      'New lots wait on this phone until it has internet. Nothing is lost.',
      action: 'Send now',
      onAction: _lots.load,
    ),
  );

  List<Widget> _list(List<LotSummary> items) {
    final page = _loader.value;
    final failure = _loader.failure;
    if (items.isEmpty) {
      return [
        if (page == null && failure == null) ...const [
          Skeleton(),
          Skeleton(),
        ] else if (page == null && failure != null)
          Notice(problem(failure), isProblem: true, action: 'Try again', onAction: _load)
        else if (_find.text.trim().isNotEmpty)
          Notice('Nothing found for \u201c${_find.text.trim()}\u201d.')
        else
          Notice(
            _isAway
                ? 'No lot is put away.'
                : 'No lots yet. Add your first one, and every cupping builds its history.',
          ),
      ];
    }
    return [
      for (final item in items)
        _Row(
          item,
          note: _isAway ? null : _noteOf(item.lot.id),
          onTap: () => widget.isChoosing ? Navigator.pop(context, item.lot) : _open(item.lot.id),
        ),
      if (page?.hasMore ?? false)
        const Padding(
          padding: EdgeInsets.only(top: 12),
          child: Text('The newest 100 lots are here. The website has all of them.', style: quiet),
        ),
    ];
  }

  String? _noteOf(String id) => _lots.refusalOf(id) != null
      ? 'Not saved. Open it to see why.'
      : _lots.isWaiting(id)
      ? 'Waiting for internet'
      : null;
}

class _Row extends StatelessWidget {
  const _Row(this.item, {required this.note, required this.onTap});

  final LotSummary item;
  final String? note;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final flavors = AppScope.of(context).flavors;
    final LotSummary(:lot, :average) = item;
    return Semantics(
      button: true,
      child: InkWell(
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 18),
          decoration: const BoxDecoration(
            border: Border(top: BorderSide(color: Palette.line)),
          ),
          child: Row(
            children: [
              Bowl(
                code: lot.bowlCode,
                colors: flavors.colorsOf(item.notes.take(Flavors.maxNotes)),
                size: 60,
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(lot.name, style: title(25)),
                    const SizedBox(height: 4),
                    Text(lot.about, style: quiet),
                    if (lot.stock.isNotEmpty) Text(lot.stock, style: quiet),
                    if (item.verdict case final verdict?)
                      Text(verdictName(verdict), style: bold.copyWith(color: inkOf(verdict))),
                    if (item.isGreenWithin case final isWithin?)
                      Text(
                        isWithin ? 'Green beans within the limits' : 'Green beans over the limits',
                        style: TextStyle(color: isWithin ? null : Palette.defect),
                      ),
                    if (item.ecxGrade case final grade?)
                      Text('Calculated ECX ${gradeName(grade).toLowerCase()}'),
                    if (note case final note?) Text(note, style: bold),
                  ],
                ),
              ),
              if (average != null) ...[
                const SizedBox(width: 12),
                ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 96),
                  child: FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Text(average.toStringAsFixed(2), style: title(32)),
                        Text(plural(item.cuppings, 'cupping'), style: quiet),
                      ],
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
