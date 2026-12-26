import 'package:flutter/material.dart';

import '../app.dart';
import '../core/api.dart';
import '../core/lab.dart';
import '../core/models.dart';
import '../core/words.dart';
import '../theme.dart';
import '../widgets/brand.dart';
import '../widgets/controls.dart';
import '../widgets/freshness.dart';
import '../widgets/photo_header.dart';
import 'lots.dart';
import 'new_session.dart';
import 'session.dart';
import 'team.dart';

class SessionsScreen extends StatefulWidget {
  const SessionsScreen({super.key, required this.lab});

  final Lab lab;

  @override
  State<SessionsScreen> createState() => _SessionsScreenState();
}

class _SessionsScreenState extends State<SessionsScreen> {
  final List<SessionSummary> _older = [];

  /// Where the next older page starts. The first page has its own.
  String? _cursor;
  bool _hasOlder = false;
  bool _isLoadingOlder = false;

  Lab get _lab => widget.lab;

  @override
  void initState() {
    super.initState();
    _lab.refresh();
    // Android closed the app in the middle of scoring: go back to the same coffee.
    if (_lab.place case final place?) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _open(place.sessionId, coffeeId: place.coffeeId);
      });
    }
  }

  Future<void> _open(String id, {String? coffeeId}) =>
      _show(SessionScreen(lab: _lab, sessionId: id, scoreCoffeeId: coffeeId));

  Future<void> _show(Widget screen) async {
    await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => screen));
    if (!mounted) return;
    // The button for a new session depends on what is kept on the phone.
    setState(() {});
    await _lab.refresh();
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

  Future<void> _signOut() async {
    final account = AppScope.of(context).account;
    if (!_lab.hasUnsent) return account.signOut();
    await confirm(
      context,
      question: 'Sign out?',
      details:
          'Some scores or lots on this phone have not reached the server yet. They will be lost.',
      action: 'Sign out and lose them',
      run: () async {
        await account.signOut();
        return null;
      },
    );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: RefreshIndicator(
      onRefresh: _reload,
      child: ListenableBuilder(
        listenable: _lab.sessions,
        builder: (context, _) {
          final loader = _lab.sessions;
          final page = loader.value;
          final cursor = _hasOlder ? _cursor : page?.nextCursor;
          return ListView(
            padding: EdgeInsets.zero,
            physics: const AlwaysScrollableScrollPhysics(),
            children: [
              PhotoHeader(
                photo: 'table',
                title: 'Welcome, ${_lab.member.name}',
                actions: [
                  if (_lab.member.isAdmin)
                    HeaderLink('Team', onPressed: () => _show(TeamScreen(lab: _lab))),
                  HeaderLink('Sign out', onPressed: _signOut),
                ],
                leading: const _SmallBrand(),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(gap, 8, gap, 40),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Semantics(header: true, child: Text('Cupping sessions', style: title(34))),
                    const SizedBox(height: 16),
                    if (_lab.member.maySetTable) ...[
                      GoldButton(
                        _lab.hasDraft ? 'Go on setting the table' : 'New session',
                        onPressed: () => _show(NewSessionScreen(lab: _lab)),
                      ),
                      const SizedBox(height: 12),
                      OutlineButton('Coffee lots', onPressed: () => _show(LotsScreen(lab: _lab))),
                      const SizedBox(height: 20),
                    ],
                    Freshness(loader: loader, onRetry: _reload),
                    if (page == null && loader.failure == null) ...const [Skeleton(), Skeleton()],
                    if (page == null && loader.failure != null)
                      Notice(
                        problem(loader.failure!),
                        isProblem: true,
                        action: 'Try again',
                        onAction: _reload,
                      ),
                    if (page != null && page.items.isEmpty)
                      Notice(
                        _lab.member.maySetTable
                            ? 'No sessions yet. Set your first table.'
                            : 'No sessions yet. Your judge will add you to one.',
                      ),
                    for (final session in [...?page?.items, ..._older])
                      _Card(session, onTap: () => _open(session.id)),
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
    ),
  );
}

class _SmallBrand extends StatelessWidget {
  const _SmallBrand();

  @override
  Widget build(BuildContext context) =>
      const Padding(padding: EdgeInsets.symmetric(vertical: 6), child: Brand());
}

class _Card extends StatelessWidget {
  const _Card(this.session, {required this.onTap});

  final SessionSummary session;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final isDark = session.isRevealed;
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Material(
        color: isDark ? Palette.roast : Palette.crema,
        borderRadius: BorderRadius.circular(12),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  session.name,
                  style: title(26, color: isDark ? Colors.white : Palette.espresso),
                ),
                const SizedBox(height: 6),
                Text(
                  '${dayOf(session.createdAt)}, ${plural(session.coffees, 'coffee')}',
                  style: TextStyle(color: isDark ? Palette.onDark : Palette.muted),
                ),
                const SizedBox(height: 8),
                Text(
                  stateOf(session),
                  style: bold.copyWith(color: isDark ? Palette.chosen : Palette.espresso),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
