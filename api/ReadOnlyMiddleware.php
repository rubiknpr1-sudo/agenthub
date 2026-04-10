<?php
namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class ReadOnlyMiddleware
{
    public function handle(Request $request, Closure $next)
    {
        $user = $request->user();

        if ($user && $user->role === 'viewer' && !$request->isMethod('GET')) {
            // Разрешаем logout для всех
            if ($request->is('api/auth/logout')) {
                return $next($request);
            }

            return response()->json([
                'message' => 'Демо-режим: только просмотр. Создание и редактирование недоступно.',
            ], 403);
        }

        return $next($request);
    }
}
