package com.study.smarteyecctvintellij.common.jwt;

import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

@Slf4j
@Component
public class JwtRequestFilter extends OncePerRequestFilter {

    @Autowired
    private JwtUtil jwtUtil;

    // [김도희] 로컬 개발: 토큰 없을 때 mock userId 자동 인증
    @Value("${app.dev.auth-bypass:false}")
    private boolean devAuthBypass;

    @Value("${app.dev.mock-user-id:1}")
    private long devMockUserId;

    // [dev] mock 로그인 토큰 (se-dev-mock:{userId})
    @Value("${app.mock-auth-enabled:true}")
    private boolean mockAuthEnabled;

    private static final String SSE_PATH = "/api/notifications/stream";
    private static final String MOCK_TOKEN_PREFIX = "se-dev-mock:";

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain) throws ServletException, IOException {
        log.info("JwtRequestFilter 실행");

        // 1) SSE 엔드포인트는 쿼리파라미터 token 으로 인증
        //    (브라우저 EventSource API는 커스텀 헤더 불가)
        String token = null;
        if (request.getRequestURI().equals(SSE_PATH)) {
            token = request.getParameter("token");
        } else {
            String authHeader = request.getHeader("Authorization");
            if (authHeader != null && authHeader.startsWith("Bearer ")) {
                token = authHeader.substring(7);
            }
        }

        // 2) 토큰 없으면 통과 (개발 모드면 mock 사용자로 인증)
        if (token == null) {
            if (devAuthBypass) {
                log.warn("DEV_AUTH_BYPASS 활성화: mock userId={} 로 인증 처리", devMockUserId);
                UsernamePasswordAuthenticationToken authenticationToken
                        = new UsernamePasswordAuthenticationToken(String.valueOf(devMockUserId), null, List.of());
                SecurityContextHolder.getContext().setAuthentication(authenticationToken);
            }
            filterChain.doFilter(request, response);
            return;
        }

        // 3) 개발용 mock 토큰 처리 (app.mock-auth-enabled=true 일 때만)
        if (mockAuthEnabled && token.startsWith(MOCK_TOKEN_PREFIX)) {
            String mockUserId = token.substring(MOCK_TOKEN_PREFIX.length());
            log.debug("Mock 인증 처리 — userId: {}", mockUserId);
            UsernamePasswordAuthenticationToken mockAuth =
                    new UsernamePasswordAuthenticationToken(mockUserId, null, List.of());
            SecurityContextHolder.getContext().setAuthentication(mockAuth);
            filterChain.doFilter(request, response);
            return;
        }

        log.info("token 체크 : {}", token);

        // 4) 토큰 검증
        try {
            String userId = jwtUtil.validateToken(token);
            if (userId != null) {
                UsernamePasswordAuthenticationToken authenticationToken
                        = new UsernamePasswordAuthenticationToken(userId, null, List.of());
                SecurityContextHolder.getContext().setAuthentication(authenticationToken);
            } else {
                log.error("토큰 검증 실패");
                response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                response.setContentType("application/json;charset=UTF-8");
                response.getWriter().write("{\"success\" : false, \"message\" : \"token invalid\"}");
                return;
            }
        } catch (ExpiredJwtException e) {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setContentType("application/json;charset=UTF-8");
            response.getWriter().write("{\"success\" : false, \"message\" : \"token expired\"}");
            return;
        } catch (JwtException | IllegalArgumentException e) {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setContentType("application/json;charset=UTF-8");
            response.getWriter().write("{\"success\" : false, \"message\" : \"token invalid\"}");
            return;
        }

        filterChain.doFilter(request, response);
    }
}
