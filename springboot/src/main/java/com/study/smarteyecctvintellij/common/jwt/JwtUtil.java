package com.study.smarteyecctvintellij.common.jwt;

import io.jsonwebtoken.*;
import io.jsonwebtoken.security.Keys;

import java.security.Key;
import java.util.Date;

public class JwtUtil {
    private final Key serectKey;
    private long accessTokenValidity;
    private long refreshTokenValidity;

    // 생성자
    public JwtUtil(String secret, long accessTokenValidity, long refreshTokenValidity) {
        this.serectKey = Keys.hmacShaKeyFor(secret.getBytes());
        this.accessTokenValidity = accessTokenValidity;
        this.refreshTokenValidity = refreshTokenValidity;
    }

    // accessToken 생성
    public String generateAccessToken(String userId) {
        return Jwts.builder()
                .setSubject(userId)
                .setIssuedAt(new Date()) // 생성 날짜
                .setExpiration(new Date(System.currentTimeMillis() + accessTokenValidity)) // 만료 날짜
                .signWith(serectKey, SignatureAlgorithm.HS256)
                .compact();
    }

    // refreshToken 생성
    public String generateRefreshToken(String userId) {
        return Jwts.builder()
                .setSubject(userId)
                .setIssuedAt(new Date()) // 생성 날짜
                .setExpiration(new Date(System.currentTimeMillis() + refreshTokenValidity)) // 만료 날짜
                .signWith(serectKey, SignatureAlgorithm.HS256)
                .compact();
    }

    // 토큰 받아서 검증해서 사용자 아이디 추출
    public String validateAndExtractuserId(String token) {
        try {
            // 넘어온 token "Bearer Token내용"
            // Bearer 는 HTTP Authorization 헤더를 통해서 토큰 전달 방식
            // token = token.substring(7) -> Bearer(공백)을 짜른 후 내용

            // 페이로드 : 토큰에 담긴 실제 정보인 **클래임**을 포함한 JSON 객체
            // 아래 parseClaimsJws(token) : 3가지 처리함
            // 1. 서명 검증 -> 위조된 토큰이면 JwtException 발생(catch로 감)
            // 2. 만료 검증 -> 만료된 토큰이면 ExpiredJwtException 발생
            // 3. payload 파싱 -> 문제가 없으면 Claims 반환
            Claims claims = Jwts.parserBuilder()
                    .setSigningKey(serectKey)
                    .build()
                    .parseClaimsJws(token)
                    .getBody();

            // 만들때 .setSubject(userId) 때문에 get을 사용하여 userId를
            // 얻어낼 수 있다.
            return claims.getSubject(); // -> key가 안맞으면 catch로
        } catch (ExpiredJwtException e) {
            // 401 "token expired" 응답
            throw e;
        } catch (JwtException | IllegalArgumentException e) {
            // 401 "token invalid" 응답
            throw new IllegalStateException("Token Error : " + e.getMessage());
        }
    }

    // ID 추출
    public String validateToken(String token) {
        try {
//            String userId = validateAndExtractuserId(token);
            return validateAndExtractuserId(token);
        } catch (ExpiredJwtException e) {
            throw e;
        }catch (Exception e) {
            return null;
        }
    }
}
