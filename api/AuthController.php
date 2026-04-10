<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\Client;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller {

    public function login(Request $request) {
        $request->validate(['email'=>'required|email','password'=>'required']);
        $client = Client::where('email', $request->email)->first();
        if (!$client || !Hash::check($request->password, $client->password)) {
            return response()->json(['message'=>'Неверный email или пароль'], 401);
        }
        $token = $client->createToken('api')->plainTextToken;
        return response()->json([
            'token'  => $token,
            'client' => $client->load('plan'),
            'role'   => $client->role ?? 'admin',
        ]);
    }

    public function me(Request $request) {
        $user = $request->user()->load('plan','bots');
        return response()->json([
            'data' => $user,
            'role' => $user->role ?? 'admin',
        ]);
    }

    public function logout(Request $request) {
        $request->user()->currentAccessToken()->delete();
        return response()->json(['message'=>'Выход выполнен']);
    }
}
