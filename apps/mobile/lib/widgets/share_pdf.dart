import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../app.dart';
import 'controls.dart';

/// Gets a PDF from the server, or says what went wrong.
typedef LoadPdf = Future<({Uint8List? pdf, String? problem})> Function();

/// Gives a PDF to another app on the phone, such as Telegram or a printer.
class SharePdf extends StatefulWidget {
  const SharePdf(
    this.text, {
    super.key,
    required this.busy,
    required this.name,
    required this.load,
  });

  final String text;

  /// What the button says while the server draws.
  final String busy;
  final String name;
  final LoadPdf load;

  @override
  State<SharePdf> createState() => _SharePdfState();
}

class _SharePdfState extends State<SharePdf> {
  bool _isBusy = false;

  Future<void> _share() async {
    final messenger = ScaffoldMessenger.of(context);
    final sharing = AppScope.of(context).sharing;
    setState(() => _isBusy = true);
    final (:pdf, :problem) = await widget.load();
    if (!mounted) return;
    setState(() => _isBusy = false);
    if (pdf == null) {
      messenger.showSnackBar(SnackBar(content: Text(problem ?? '')));
      return;
    }
    await sharing.pdf(pdf, widget.name);
  }

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 8),
    child: LinkButton(_isBusy ? widget.busy : widget.text, onPressed: _isBusy ? null : _share),
  );
}
