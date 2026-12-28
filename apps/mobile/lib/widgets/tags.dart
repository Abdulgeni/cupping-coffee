import 'package:flutter/material.dart';

import '../core/models.dart';
import '../core/roast.dart';
import '../core/words.dart';
import '../theme.dart';
import 'controls.dart';

/// The two halves of a double-blind table. Nobody gets both.
class Tags extends StatefulWidget {
  const Tags(this.session, {super.key, required this.onSwapped});

  final SessionDetail session;

  /// Says that the codes are on. What went wrong, or null.
  final Future<String?> Function() onSwapped;

  @override
  State<Tags> createState() => _TagsState();
}

class _TagsState extends State<Tags> {
  bool _isBusy = false;
  String? _problem;

  Future<void> _done() async {
    setState(() {
      _isBusy = true;
      _problem = null;
    });
    final problem = await widget.onSwapped();
    if (!mounted) return;
    setState(() {
      _isBusy = false;
      _problem = problem;
    });
  }

  @override
  Widget build(BuildContext context) {
    final SessionDetail(:helper, :nameTags, :codeTags) = widget.session;
    if (helper == null) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (nameTags != null) ...[
          ..._head(
            'Put a tag on each sample',
            'Write the tag on the sample, and no name. Then give all of them to ${helper.name}, '
                'who swaps the tags for codes while you are away.',
          ),
          for (final (:tag, :identity, :roast) in nameTags)
            _Row(
              tag,
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(identity.name, style: bold),
                  Text(describeCoffee(identity), style: quiet),
                  ?_warning(roast),
                ],
              ),
            ),
          const SizedBox(height: 24),
        ],
        if (codeTags != null) ...[
          ..._head(
            'Swap the tags for the codes',
            'Each sample has a tag. Take it off and put the code on its bowls. Do it alone, and '
                'tell nobody which tag got which code.',
          ),
          for (final (:tag, :code) in codeTags)
            _Row(tag, Text(code, style: number(30), semanticsLabel: 'gets the code $code')),
          const SizedBox(height: 20),
          if (helper.isDone)
            const Notice('You said that the codes are on. The panel can score.')
          else
            GoldButton(
              _isBusy ? 'One moment\u2026' : 'The codes are on',
              onPressed: _isBusy ? null : _done,
            ),
          if (_problem case final problem?) ...[
            const SizedBox(height: 12),
            Notice(problem, isProblem: true),
          ],
          const SizedBox(height: 36),
        ] else if (!helper.isDone) ...[
          Notice('The codes are not on the bowls yet. ${helper.name} puts them on.'),
          const SizedBox(height: 32),
        ],
      ],
    );
  }

  List<Widget> _head(String words, String text) => [
    Semantics(header: true, child: Text(words, style: title(26))),
    const SizedBox(height: 6),
    Text(text, style: quiet),
    const SizedBox(height: 14),
  ];

  Widget? _warning(SampleRoast? roast) {
    if (roast == null) return null;
    final (:state, title: words, :text) = roast.judge(DateTime.now());
    if (state == SampleState.ready) return null;
    return Text('$words. $text', style: const TextStyle(color: Palette.defect));
  }
}

class _Row extends StatelessWidget {
  const _Row(this.tag, this.child);

  final String tag;
  final Widget child;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Container(
      padding: const EdgeInsets.symmetric(vertical: 12),
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: Palette.line)),
      ),
      child: Row(
        children: [
          CustomPaint(
            painter: _Paper(),
            child: Container(
              constraints: const BoxConstraints(minWidth: 66),
              padding: const EdgeInsets.fromLTRB(30, 7, 14, 7),
              child: Text(
                tag,
                style: number(24),
                textAlign: TextAlign.center,
                semanticsLabel: 'Tag $tag',
              ),
            ),
          ),
          const SizedBox(width: 18),
          Expanded(child: child),
        ],
      ),
    ),
  );
}

/// A paper tag with a hole for the string.
class _Paper extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final Size(:width, :height) = size;
    canvas
      ..drawPath(
        Path()..addPolygon([
          const Offset(14, 0),
          Offset(width, 0),
          Offset(width, height),
          Offset(14, height),
          Offset(0, height / 2),
        ], true),
        Paint()..color = Palette.goldLight,
      )
      ..drawCircle(Offset(17, height / 2), 4, Paint()..color = Palette.porcelain);
  }

  @override
  bool shouldRepaint(_Paper oldDelegate) => false;
}
