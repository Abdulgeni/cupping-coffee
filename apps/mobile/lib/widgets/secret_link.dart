import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../app.dart';
import '../theme.dart';
import 'controls.dart';

/// A link that is shown only once, to send to one person.
class SecretLink extends StatefulWidget {
  const SecretLink({
    super.key,
    required this.link,
    required this.to,
    required this.rules,
    required this.message,
  });

  final String link;

  /// Who may have it.
  final String to;

  /// How long it works.
  final String rules;

  /// What the person gets, together with the link.
  final String message;

  @override
  State<SecretLink> createState() => _SecretLinkState();
}

class _SecretLinkState extends State<SecretLink> {
  bool _isCopied = false;

  Future<void> _copy() async {
    await Clipboard.setData(ClipboardData(text: widget.link));
    if (mounted) setState(() => _isCopied = true);
  }

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(color: Palette.crema, borderRadius: BorderRadius.circular(12)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text.rich(
            TextSpan(
              text: 'Send this link only to ',
              children: [
                TextSpan(text: widget.to, style: bold),
                TextSpan(text: '. ${widget.rules}'),
              ],
            ),
          ),
          const SizedBox(height: 16),
          GoldButton(
            'Send the link',
            onPressed: () => AppScope.of(context).sharing.text(widget.message),
          ),
          const SizedBox(height: 4),
          LinkButton(_isCopied ? 'Copied' : 'Copy the link', onPressed: _copy),
        ],
      ),
    ),
  );
}
