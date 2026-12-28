import 'package:flutter/material.dart';

import '../core/api.dart';
import '../core/description.dart';
import '../core/draft.dart';
import '../core/lab.dart';
import '../core/lot.dart';
import '../core/roast.dart';
import '../core/words.dart';
import '../theme.dart';
import '../widgets/choices.dart';
import '../widgets/controls.dart';
import '../widgets/freshness.dart';
import '../widgets/photo_header.dart';
import 'lots.dart';
import 'session.dart';
import '../core/tables.dart';

/// Setting the table: the coffees, the form and who will cup.
class NewSessionScreen extends StatefulWidget {
  const NewSessionScreen({super.key, required this.lab, this.lot});

  final Lab lab;

  /// Goes on the table straight away, next to what is there already.
  final Lot? lot;

  @override
  State<NewSessionScreen> createState() => _NewSessionScreenState();
}

class _NewSessionScreenState extends State<NewSessionScreen> {
  late final SessionDraft _draft = widget.lab.openDraft();
  late final _name = TextEditingController(text: _draft.name);
  late final _grams = TextEditingController(text: _draft.recipe.grams);
  bool _isBusy = false;
  String? _problem;

  @override
  void initState() {
    super.initState();
    if (widget.lot case final lot?) _draft.addLot(lot);
    _load();
  }

  @override
  void dispose() {
    _name.dispose();
    _grams.dispose();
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

  Future<void> _choose(int place) async {
    FocusScope.of(context).unfocus();
    final lot = await Navigator.push(
      context,
      MaterialPageRoute<Lot>(builder: (_) => LotsScreen(lab: widget.lab, isChoosing: true)),
    );
    if (lot == null || !mounted) return;
    _draft.change(() => _draft.coffees[place] = DraftCoffee.of(lot));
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
        listenable: Listenable.merge([
          _draft,
          widget.lab.members,
          widget.lab.protocols,
          widget.lab.lots.inStore,
          widget.lab.roasts,
        ]),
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
                    ..._kinds(),
                    const SizedBox(height: 36),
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
                    const SizedBox(height: 24),
                    ..._plan(),
                    const SizedBox(height: 28),
                    ..._forms(),
                    const SizedBox(height: 36),
                    ..._recipe(),
                    const SizedBox(height: 36),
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

  List<Widget> _kinds() {
    final me = widget.lab.member;
    return [
      Semantics(header: true, child: Text('What kind of table?', style: title(26))),
      const SizedBox(height: 8),
      for (final kind in TableKind.values)
        ChoiceRow(
          kind.title,
          isChosen: _draft.kind == kind,
          isSingle: true,
          onTap: () => _draft.change(() => _draft.kind = kind),
        ),
      const SizedBox(height: 8),
      Text(_draft.kind.text, style: quiet),
      if (_draft.kind == TableKind.doubleBlind) ...[
        const SizedBox(height: 24),
        const Text('Who swaps the tags for the codes?', style: bold),
        for (final member in [...?widget.lab.members.value])
          if (member.id != me.id)
            ChoiceRow(
              member.name,
              isChosen: _draft.helperId == member.id,
              isSingle: true,
              onTap: () => _draft.change(() => _draft.helperId = member.id),
            ),
        const SizedBox(height: 8),
        const Text('The helper never sees the names, so the helper may cup too.', style: quiet),
      ],
    ];
  }

  /// When it is, what it is for, and how the codes look.
  List<Widget> _plan() => [
    const Text('When?', style: bold),
    const SizedBox(height: 4),
    Text(switch (_draft.heldAt) {
      null => 'It starts now',
      final time => plannedFor(time),
    }),
    Wrap(
      spacing: 24,
      children: [
        LinkButton('Choose a day', onPressed: _pickTime),
        if (_draft.heldAt != null)
          LinkButton('Start now', onPressed: () => _draft.change(() => _draft.heldAt = null)),
      ],
    ),
    const SizedBox(height: 20),
    const Text('What is it for?', style: bold),
    const SizedBox(height: 8),
    _chips(
      categories,
      chosen: _draft.category,
      // Another tap takes it off again.
      onTap: (id) => _draft.category = _draft.category == id ? null : id,
    ),
    const SizedBox(height: 24),
    const Text('Codes', style: bold),
    const SizedBox(height: 8),
    _chips(codeStyles, chosen: _draft.codes, onTap: (id) => _draft.codes = id),
  ];

  Widget _chips(
    Map<String, String> choices, {
    required String? chosen,
    required void Function(String id) onTap,
  }) => Wrap(
    spacing: 8,
    runSpacing: 8,
    children: [
      for (final MapEntry(key: id, value: name) in choices.entries)
        Choice(
          isChosen: chosen == id,
          onTap: () => _draft.change(() => onTap(id)),
          color: chosen == id ? Palette.chosen : Palette.crema,
          radius: 24,
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
          child: Text(name, style: chosen == id ? bold : null),
        ),
    ],
  );

  Future<void> _pickTime() async {
    FocusScope.of(context).unfocus();
    final now = labTime(DateTime.now());
    final before = _draft.heldAt == null ? now : labTime(_draft.heldAt!);
    final day = await showDatePicker(
      context: context,
      initialDate: before,
      firstDate: before.isBefore(now) ? before : now,
      lastDate: now.add(const Duration(days: 365)),
    );
    if (day == null || !mounted) return;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(hour: before.hour, minute: before.minute),
      helpText: 'Addis Ababa time',
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(context).copyWith(alwaysUse24HourFormat: true),
        child: child!,
      ),
    );
    if (time == null || !mounted) return;
    _draft.change(() => _draft.heldAt = fromLabTime(day, time.hour, time.minute));
  }

  List<Widget> _coffees() => [
    Semantics(header: true, child: Text('Coffees', style: title(26))),
    const SizedBox(height: 6),
    Text(
      '${switch (_draft.kind) {
        TableKind.blind => 'Only you see these names until the reveal. Cuppers see codes.',
        TableKind.doubleBlind => 'You see these names with a tag, and never with their code, until the reveal.',
        TableKind.open => 'Everybody at the table sees these names.',
      }} What you type is kept on this phone.',
      style: quiet,
    ),
    const SizedBox(height: 12),
    for (final (i, coffee) in _draft.coffees.indexed)
      _CoffeeFields(
        key: ObjectKey(coffee),
        number: i + 1,
        coffee: coffee,
        roast: switch (coffee.lotId) {
          final lotId? => widget.lab.roasts.newestFor(lotId),
          null => null,
        },
        onChange: _draft.change,
        onChoose: () => _choose(i),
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
    final form = forms.where((form) => form.id == chosen).firstOrNull;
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
      if (form != null && canDescribe(form)) ...[
        const SizedBox(height: 28),
        const Text('Describe the coffees too?', style: bold),
        ChoiceRow(
          'Yes, also say how strong each part is',
          isChosen: _draft.describes,
          onTap: () => _draft.change(() => _draft.describes = !_draft.describes),
        ),
        const SizedBox(height: 6),
        const Text(
          'Cuppers then add a strength from 0 to 15, the main tastes and the mouthfeel. '
          'It takes longer, and it never changes the score.',
          style: quiet,
        ),
      ],
    ];
  }

  List<Widget> _recipe() {
    final recipe = _draft.recipe;
    Widget number(
      String label, {
      String? text,
      TextEditingController? controller,
      required void Function(String text) onChange,
    }) => Labelled(
      label,
      child: TextFormField(
        controller: controller,
        initialValue: text,
        keyboardType: const TextInputType.numberWithOptions(decimal: true),
        onChanged: (text) => _draft.change(() => onChange(text)),
      ),
    );
    return [
      Semantics(header: true, child: Text('Recipe', style: title(24))),
      const SizedBox(height: 14),
      number(
        'One bowl holds (ml)',
        text: recipe.milliliters,
        onChange: (text) {
          recipe.setBowl(text);
          _grams.text = recipe.grams;
        },
      ),
      const SizedBox(height: 6),
      const Text(
        'Fill a bowl to the rim to know its size. The coffee follows from it: 8.25 g for 150 ml.',
        style: quiet,
      ),
      const SizedBox(height: 14),
      number('Coffee for it (g)', controller: _grams, onChange: (text) => recipe.grams = text),
      const SizedBox(height: 14),
      number('Water (\u00b0C)', text: recipe.celsius, onChange: (text) => recipe.celsius = text),
      const SizedBox(height: 14),
      const Text('Break the crust after', style: bold),
      const SizedBox(height: 6),
      Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          for (final minute in [3, 4, 5])
            Choice(
              isChosen: recipe.breakAfter == minute,
              onTap: () => _draft.change(() => recipe.breakAfter = minute),
              color: recipe.breakAfter == minute ? Palette.chosen : Palette.crema,
              radius: 24,
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
              child: Text('$minute minutes', style: recipe.breakAfter == minute ? bold : null),
            ),
        ],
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
      if (_draft.kind == TableKind.blind && _draft.cupperIds.contains(me.id))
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
    required this.roast,
    required this.onChange,
    required this.onChoose,
    required this.onRemove,
  });

  final int number;
  final DraftCoffee coffee;

  /// The newest one of its lot. Null when nobody wrote one down.
  final SampleRoast? roast;
  final void Function(VoidCallback edit) onChange;
  final VoidCallback onChoose;
  final VoidCallback? onRemove;

  @override
  State<_CoffeeFields> createState() => _CoffeeFieldsState();
}

class _CoffeeFieldsState extends State<_CoffeeFields> {
  // With a lot, these start empty: its words are not typed words.
  late final _name = TextEditingController(text: _isTyped ? widget.coffee.name : '');
  late final _origin = TextEditingController(text: _isTyped ? widget.coffee.origin : '');

  bool get _isTyped => widget.coffee.lotId == null;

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
          if (coffee.lotId != null)
            ..._chosenLot(coffee)
          else ...[
            Align(
              alignment: Alignment.centerLeft,
              child: LinkButton('Choose from your lots', onPressed: widget.onChoose),
            ),
            ..._typed(coffee),
          ],
        ],
      ),
    );
  }

  List<Widget> _chosenLot(DraftCoffee coffee) => [
    const SizedBox(height: 8),
    Container(
      padding: const EdgeInsets.fromLTRB(18, 16, 18, 6),
      decoration: BoxDecoration(color: Palette.crema, borderRadius: BorderRadius.circular(12)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(coffee.name, style: bold),
          Text(coffee.origin, style: quiet),
          ..._roast(coffee),
          Wrap(
            spacing: 24,
            children: [
              LinkButton('Choose another', onPressed: widget.onChoose),
              LinkButton(
                'Type it in',
                onPressed: () => widget.onChange(() {
                  coffee
                    ..lotId = null
                    ..name = _name.text
                    ..origin = _origin.text;
                }),
              ),
            ],
          ),
        ],
      ),
    ),
  ];

  /// Says whether the newest sample is ready, before it goes on the table.
  List<Widget> _roast(DraftCoffee coffee) {
    final roast = widget.roast;
    if (roast == null) {
      return const [
        SizedBox(height: 10),
        Text('No roast is written down for this lot.', style: quiet),
      ];
    }
    void toggle() => widget.onChange(() => coffee.usesRoast = !coffee.usesRoast);
    if (!coffee.usesRoast) {
      return [
        const SizedBox(height: 10),
        const Text('The report will not say how it was roasted.', style: quiet),
        LinkButton('Use the newest roast', onPressed: toggle),
      ];
    }
    final now = DateTime.now();
    final (:state, title: words, :text) = roast.judge(now);
    final isReady = state == SampleState.ready;
    return [
      const SizedBox(height: 10),
      Text.rich(
        TextSpan(
          children: [
            TextSpan(
              text: '$words. ',
              style: isReady ? bold : bold.copyWith(color: Palette.defect),
            ),
            TextSpan(text: '${roast.sayRoasted(now)}.${isReady ? '' : ' $text'}'),
          ],
        ),
      ),
      LinkButton('It is another roast', onPressed: toggle),
    ];
  }

  List<Widget> _typed(DraftCoffee coffee) => [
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
  ];
}
