<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>@yield('title', 'Sprint 2 Workspace') | HireIQ</title>
    <link rel="stylesheet" href="{{ asset('css/hireiq.css') }}">
</head>
<body>
    <header class="navbar">
        <div class="navbar-inner">
            <a href="{{ route('pipeline.index') }}" class="brand">
                <span>HireIQ</span>
                <span class="brand-tag">Sprint 2: F8 Pipeline &amp; F9 Interviews</span>
            </a>

            @auth
                <nav class="nav-actions">
                    <a href="{{ route('pipeline.index') }}"
                       class="nav-link {{ request()->routeIs('pipeline.*') ? 'active' : '' }}">
                        Kanban Pipeline (F8)
                    </a>
                    <a href="{{ route('interviews.index') }}"
                       class="nav-link {{ request()->routeIs('interviews.*') ? 'active' : '' }}">
                        Interview Scheduler &amp; Calendar (F9)
                    </a>
                    <span class="user-pill">
                        {{ auth()->user()->name }} ({{ str_replace('_', ' ', ucfirst(auth()->user()->role)) }})
                    </span>
                    <form method="POST" action="{{ route('logout') }}" style="margin:0;">
                        @csrf
                        <button type="submit" class="btn btn-sm btn-secondary">Logout</button>
                    </form>
                </nav>
            @endauth
        </div>
    </header>

    <main class="container">
        @if(session('success'))
            <div class="alert alert-success">{{ session('success') }}</div>
        @endif

        @if(session('warning'))
            <div class="alert alert-warning">{{ session('warning') }}</div>
        @endif

        @if($errors->any())
            <div class="alert alert-error">
                <strong>Please fix the following issues:</strong>
                <ul style="margin:6px 0 0 18px; padding:0;">
                    @foreach($errors->all() as $error)
                        <li>{{ $error }}</li>
                    @endforeach
                </ul>
            </div>
        @endif

        @yield('content')
    </main>
</body>
</html>
