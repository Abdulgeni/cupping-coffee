import 'package:flutter/material.dart';

import '../core/api.dart';
import '../core/draft.dart';
import '../core/lab.dart';
import '../core/words.dart';
import '../theme.dart';
import '../widgets/choices.dart';
import '../widgets/controls.dart';
import '../widgets/freshness.dart';
import '../widgets/photo_header.dart';
import 'session.dart';

/// Setting the table: the coffees, the form and who will cup.
class NewSessionScreen extends StatefulWidget {
  const NewSessionScreen({super.key, required this.lab});

  final Lab lab;

  @override
  State<NewSessionScreen> createState() => _NewSessionScreenState();
}

class _NewSessionScreenState extends State<NewSessionScreen> {
  late final SessionDraft _draft = widget.lab.openDraft();
  late final _name = TextEditingController(text: _draft.name);
  bool _isBusy = false;
  String? _problem;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _name.dispose();
    _draft.dispose();
    super.dispose();
  }

  Future<void> _load() => Future.wait([widget.lab.members.load(), widget.lab.protocols.load()]);

  void _startAgain() {
    widget.lab.forgetDraft();
    Navigator.pushReplacement(
      context,
      MaterialPageRoute<void>(builder: (_) => NewSessionScreen(lab: widget.lab)),
    );
  }

  Future<void> _set() async {
    FocusScope.of(context).unfocus();
    setState(() {
      _isBusy = true;
      _problem = null;
    });
    final (:id, :problem) = await widget.lab.setTable(_draft);
    if (!mounted) return;
    if (id == null) {
      return setState(() {
        _isBusy = false;
        _problem = problem;
      });
    }
    await Navigator.pushReplacement(
      context,
      MaterialPageRoute<void>(
        builder: (_) => SessionScreen(lab: widget.lab, sessionId: id),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SingleChildScrollView(
      child: ListenableBuilder(
        listenable: Listenable.merge([_draft, widget.lab.members, widget.lab.protocols]),
        builder: (context, _) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const PhotoHeader(photo: 'table', title: 'Set the table', leading: HeaderBack()),
            SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(gap, 8, gap, 40),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    ..._coffees(),
                    const SizedBox(height: 40),
                    Labelled(
                      'Session name',
                      child: TextField(
                        controller: _name,
                        maxLength: 80,
                        decoration: const InputDecoration(counterText: ''),
                        onChanged: (text) => _draft.change(() => _draft.name = text),
                      ),
                    ),
                    const SizedBox(height: 28),
                    ..._forms(),
                    const SizedBox(height: 28),
                    ..._cuppers(),
                    const SizedBox(height: 28),
                    if (_problem case final problem?) ...[
                      Notice(problem, isProblem: true),
                      const SizedBox(height: 16),
                    ],
                    GoldButton(
                      _isBusy ? 'Setting the table\u2026' : 'Set the table',
                      onPressed: _isBusy ? null : _set,
                    ),
                    if (widget.lab.hasDraft && !_isBusy)
                      LinkButton('Start again', onPressed: _startAgain),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    ),
  );

  List<Widget> _coffees() => [
    Semantics(header: true, child: Text('Coffees', style: title(34))),
    const SizedBox(height: 6),
    const Text(
      'Only you see these names until the reveal. Cuppers see codes. '
      'What you type is kept on this phone.',
      style: quiet,
    ),
    const SizedBox(height: 12),
    for (final (i, coffee) in _draft.coffees.indexed)
      _CoffeeFields(
        key: ObjectKey(coffee),
        number: i + 1,
        coffee: coffee,
        onChange: _draft.change,
        onRemove: _draft.coffees.length == 1
            ? null
            : () => _draft.change(() => _draft.coffees.remove(coffee)),
      ),
    if (_draft.coffees.length < SessionDraft.maxCoffees)
      OutlineButton(
        'Add a coffee',
        onPressed: () => _draft.change(() => _draft.coffees.add(DraftCoffee())),
      ),
  ];

  List<Widget> _forms() {
    final forms = widget.lab.protocols.value ?? const [];
    final chosen = _draft.protocolId ?? forms.firstOrNull?.id;
    return [
      const Text('Form', style: bold),
      if (forms.isEmpty) const Skeleton(height: 56),
      for (final form in forms)
        ChoiceRow(
          form.name,
          isChosen: form.id == chosen,
          isSingle: true,
          onTap: () => _draft.change(() => _draft.protocolId = form.id),
        ),
    ];
  }

  List<Widget> _cuppers() {
    final loader = widget.lab.members;
    final me = widget.lab.member;
    final team = loader.value;
    return [
      const Text('Who will cup?', style: bold),
      const SizedBox(height: 4),
      if (team == null && loader.failure == null) const Skeleton(height: 56),
      if (team == null && loader.failure != null)
        Notice(problem(loader.failure!), isProblem: true, action: 'Try again', onAction: _load)
      else
        Freshness(loader: loader, onRetry: _load),
      for (final member in [...?team])
        ChoiceRow(
          member.id == me.id ? '${member.name} (you)' : member.name,
          isChosen: _draft.cupperIds.contains(member.id),
          onTap: () => _draft.toggleCupper(member.id),
        ),
      if (_draft.cupperIds.contains(me.id))
        const Padding(
          padding: EdgeInsets.only(top: 8),
          child: Text(
            'You know the names, so your own scores will be shown but not counted in the average.',
            style: quiet,
          ),
        ),
    ];
  }
}

class _CoffeeFields extends StatefulWidget {
  const _CoffeeFields({
    super.key,
    required this.number,
    required this.coffee,
    required this.onChange,
    required this.onRemove,
  });

  final int number;
  final DraftCoffee coffee;
  final void Function(VoidCallback edit) onChange;
  final VoidCallback? onRemove;

  @override
  State<_CoffeeFields> createState() => _CoffeeFieldsState();
}

class _CoffeeFieldsState extends State<_CoffeeFields> {
  late final _name = TextEditingController(text: widget.coffee.name);
  late final _origin = TextEditingController(text: widget.coffee.origin);

  @override
  void dispose() {
    _name.dispose();
    _origin.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final coffee = widget.coffee;
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 20),
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: Palette.line)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(child: Text('Coffee ${widget.number}', style: title(24))),
              if (widget.onRemove != null) LinkButton('Remove', onPressed: widget.onRemove),
            ],
          ),
          const SizedBox(height: 8),
          Labelled(
            'Lot or farm name',
            child: TextField(
              controller: _name,
              maxLength: 80,
              textCapitalization: TextCapitalization.words,
              textInputAction: TextInputAction.next,
              decoration: const InputDecoration(counterText: ''),
              onChanged: (text) => widget.onChange(() => coffee.name = text),
            ),
          ),
          const SizedBox(height: 14),
          Labelled(
            'Origin',
            child: TextField(
              controller: _origin,
              maxLength: 80,
              textCapitalization: TextCapitalization.words,
              textInputAction: TextInputAction.done,
              decoration: const InputDecoration(counterText: '', hintText: 'Yirgacheffe'),
              onChanged: (text) => widget.onChange(() => coffee.origin = text),
            ),
          ),
          const SizedBox(height: 14),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final MapEntry(key: id, value: name) in processes.entries)
                Choice(
                  isChosen: coffee.process == id,
                  onTap: () => widget.onChange(() => coffee.process = id),
                  color: coffee.process == id ? Palette.chosen : Palette.crema,
                  radius: 24,
                  padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
                  child: Text(name, style: coffee.process == id ? bold : null),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
