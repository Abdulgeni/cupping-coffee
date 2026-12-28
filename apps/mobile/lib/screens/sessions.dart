import 'package:flutter/material.dart';

import '../core/api.dart';
import '../core/lab.dart';
import '../core/models.dart';
import '../theme.dart';
import '../widgets/controls.dart';
import '../widgets/freshness.dart';
import '../widgets/photo_header.dart';
import '../widgets/rows.dart';
import 'new_session.dart';
import 'session.dart';

/// Every table, the open ones and the finished ones.
class SessionsScreen extends StatefulWidget {
  const SessionsScreen({super.key, required this.lab, required this.show});

  final Lab lab;
  final Future<void> Function(Widget screen) show;

  @override
  State<SessionsScreen> createState() => _SessionsScreenState();
}

class _SessionsScreenState extends State<SessionsScreen> {
  final _find = TextEditingController();
  final List<SessionSummary> _older = [];

  /// Null for all of them.
  bool? _isRevealed;

  /// Where the next older page starts. The first page has its own.
  String? _cursor;
  bool _hasOlder = false;
  bool _isLoadingOlder = false;

  Lab get _lab => widget.lab;

  @override
  void dispose() {
    _find.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    setState(() {
      _older.clear();
      _hasOlder = false;
    });
    await _lab.refresh();
  }

  Future<void> _loadOlder(String cursor) async {
    setState(() => _isLoadingOlder = true);
    final page = await _lab.older(cursor);
    if (!mounted) return;
    setState(() {
      _isLoadingOlder = false;
      if (page == null) return;
      _older.addAll(page.items);
      _cursor = page.nextCursor;
      _hasOlder = true;
    });
  }

  bool _isWanted(SessionSummary session) =>
      (_isRevealed == null || session.isRevealed == _isRevealed) &&
      session.name.toLowerCase().contains(_find.text.trim().toLowerCase());

  @override
  Widget build(BuildContext context) => RefreshIndicator(
    onRefresh: _reload,
    child: ListenableBuilder(
      listenable: Listenable.merge([_lab.sessions, _find]),
      builder: (context, _) {
        final loader = _lab.sessions;
        final page = loader.value;
        final cursor = _hasOlder ? _cursor : page?.nextCursor;
        final items = [...?page?.items, ..._older].where(_isWanted).toList();
        return ListView(
          padding: EdgeInsets.zero,
          physics: const AlwaysScrollableScrollPhysics(),
          children: [
            const PhotoHeader(photo: 'table', title: 'Cupping sessions'),
            Padding(
              padding: const EdgeInsets.fromLTRB(gap, 14, gap, 36),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (_lab.member.maySetTable) ...[
                    GoldButton(
                      _lab.hasDraft ? 'Go on setting the table' : 'New session',
                      onPressed: () => widget.show(NewSessionScreen(lab: _lab)),
                    ),
                    const SizedBox(height: 16),
                  ],
                  TextField(
                    controller: _find,
                    textInputAction: TextInputAction.search,
                    decoration: const InputDecoration(
                      hintText: 'Name of the session',
                      prefixIcon: Icon(Icons.search_rounded, semanticLabel: 'Find a session'),
                    ),
                  ),
                  const SizedBox(height: 6),
                  ChipLine(
                    chips: [
                      for (final (name, isRevealed) in const [
                        ('All', null),
                        ('Open', false),
                        ('Finished', true),
                      ])
                        (
                          name: name,
                          count: null,
                          isChosen: _isRevealed == isRevealed,
                          onTap: () => setState(() => _isRevealed = isRevealed),
                        ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Freshness(loader: loader, onRetry: _reload),
                  if (page == null && loader.failure == null) ...const [Skeleton(), Skeleton()],
                  if (page == null && loader.failure != null)
                    Notice(
                      problem(loader.failure!),
                      isProblem: true,
                      action: 'Try again',
                      onAction: _reload,
                    ),
                  if (page != null && items.isEmpty) Notice(_nothing(page)),
                  for (final session in items)
                    SessionRow(
                      session,
                      onTap: () => widget.show(SessionScreen(lab: _lab, sessionId: session.id)),
                    ),
                  if (cursor != null && loader.failure == null)
                    Center(
                      child: LinkButton(
                        _isLoadingOlder ? 'Loading\u2026' : 'Older sessions',
                        onPressed: _isLoadingOlder ? null : () => _loadOlder(cursor),
                      ),
                    ),
                ],
              ),
            ),
          ],
        );
      },
    ),
  );

  String _nothing(SessionPage page) {
    if (page.items.isEmpty) {
      return _lab.member.maySetTable
          ? 'No sessions yet. Set your first table.'
          : 'No sessions yet. Your judge will add you to one.';
    }
    if (_find.text.trim().isNotEmpty) return 'Nothing found for \u201c${_find.text.trim()}\u201d.';
    return _isRevealed == false ? 'No table is open.' : 'No table is finished.';
  }
}
