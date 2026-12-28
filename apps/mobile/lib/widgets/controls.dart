import 'package:flutter/material.dart';

import '../theme.dart';

/// The gold button. One for each screen: the next thing to do.
class GoldButton extends StatelessWidget {
  const GoldButton(this.text, {super.key, required this.onPressed});

  final String text;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) => _Press(
    text,
    onPressed: onPressed,
    decoration: onPressed == null
        ? const BoxDecoration(color: Color(0xffefe2cf), borderRadius: corners)
        : const BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [Palette.goldLight, Palette.gold],
            ),
            borderRadius: corners,
          ),
  );
}

class OutlineButton extends StatelessWidget {
  const OutlineButton(this.text, {super.key, required this.onPressed});

  final String text;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) => _Press(
    text,
    onPressed: onPressed,
    decoration: BoxDecoration(
      borderRadius: corners,
      border: Border.all(color: Palette.goldDark, width: 1.5),
    ),
  );
}

class _Press extends StatelessWidget {
  const _Press(this.text, {required this.onPressed, required this.decoration});

  final String text;
  final VoidCallback? onPressed;
  final Decoration decoration;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    enabled: onPressed != null,
    child: Material(
      type: MaterialType.transparency,
      child: Ink(
        decoration: decoration,
        child: InkWell(
          borderRadius: corners,
          onTap: onPressed,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 52),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 12),
              child: Center(
                widthFactor: 1,
                heightFactor: 1,
                child: Text(
                  text,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 17,
                    height: 1.2,
                    fontWeight: FontWeight.w600,
                    color: onPressed == null ? Palette.muted : Palette.espresso,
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

/// Text that can be pressed, for the less important things.
class LinkButton extends StatelessWidget {
  const LinkButton(this.text, {super.key, required this.onPressed, this.isDanger = false});

  final String text;
  final VoidCallback? onPressed;

  /// For something that takes a thing away.
  final bool isDanger;

  @override
  Widget build(BuildContext context) => TextButton(
    onPressed: onPressed,
    style: TextButton.styleFrom(
      foregroundColor: isDanger ? Palette.defect : Palette.espresso,
      minimumSize: const Size(48, 48),
      padding: const EdgeInsets.symmetric(horizontal: 4),
    ),
    child: Text(
      text,
      style: const TextStyle(
        fontFamily: 'InstrumentSans',
        fontSize: 16,
        fontWeight: FontWeight.w600,
        decoration: TextDecoration.underline,
      ),
    ),
  );
}

/// A field with its name above it.
class Labelled extends StatelessWidget {
  const Labelled(this.text, {super.key, required this.child});

  final String text;
  final Widget child;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(text, style: bold),
        const SizedBox(height: 6),
        child,
      ],
    ),
  );
}

/// Something the person should know, on a quiet ground.
class Notice extends StatelessWidget {
  const Notice(this.text, {super.key, this.isProblem = false, this.action, this.onAction});

  final String text;
  final bool isProblem;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Container(
      width: double.infinity,
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: isProblem ? const Color(0xfff8e1dc) : Palette.crema,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(text, style: TextStyle(color: isProblem ? Palette.defect : null)),
          if (action case final action?) LinkButton(action, onPressed: onAction),
        ],
      ),
    ),
  );
}

/// A place that is still loading.
class Skeleton extends StatelessWidget {
  const Skeleton({super.key, this.height = 116});

  final double height;

  @override
  Widget build(BuildContext context) => Container(
    height: height,
    margin: const EdgeInsets.only(bottom: 12),
    decoration: BoxDecoration(color: Palette.crema, borderRadius: BorderRadius.circular(12)),
  );
}

/// Asks before something that cannot be undone. It stays open while [run] works,
/// and shows what went wrong. True when it was done.
Future<bool> confirm(
  BuildContext context, {
  required String question,
  required String details,
  required String action,
  required Future<String?> Function() run,
}) async {
  final done = await showDialog<bool>(
    context: context,
    builder: (_) => _Confirm(question: question, details: details, action: action, run: run),
  );
  return done ?? false;
}

class _Confirm extends StatefulWidget {
  const _Confirm({
    required this.question,
    required this.details,
    required this.action,
    required this.run,
  });

  final String question;
  final String details;
  final String action;
  final Future<String?> Function() run;

  @override
  State<_Confirm> createState() => _ConfirmState();
}

class _ConfirmState extends State<_Confirm> {
  bool _isBusy = false;
  String? _problem;

  Future<void> _go() async {
    setState(() {
      _isBusy = true;
      _problem = null;
    });
    final problem = await widget.run();
    if (!mounted) return;
    if (problem == null) return Navigator.pop(context, true);
    setState(() {
      _isBusy = false;
      _problem = problem;
    });
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !_isBusy,
    child: Dialog(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Semantics(header: true, child: Text(widget.question, style: title(28))),
            const SizedBox(height: 12),
            Text(widget.details),
            if (_problem case final problem?) ...[
              const SizedBox(height: 16),
              Notice(problem, isProblem: true),
            ],
            const SizedBox(height: 24),
            GoldButton(
              _isBusy ? 'One moment\u2026' : widget.action,
              onPressed: _isBusy ? null : _go,
            ),
            LinkButton('Go back', onPressed: _isBusy ? null : () => Navigator.pop(context, false)),
          ],
        ),
      ),
    ),
  );
}

/// Leaves a cupper out, or with [isOut] counts them again.
typedef LeaveOutAction = Future<void> Function(String cupperId, String name, {required bool isOut});

/// Beside the name of somebody from outside the lab.
class GuestMark extends StatelessWidget {
  const GuestMark({super.key});

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
    decoration: BoxDecoration(color: Palette.crema, borderRadius: BorderRadius.circular(10)),
    child: const Text(
      'Guest',
      style: TextStyle(color: Palette.muted, fontSize: 13, fontWeight: FontWeight.w600),
    ),
  );
}
