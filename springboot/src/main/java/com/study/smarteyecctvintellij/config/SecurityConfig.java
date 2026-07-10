package com.study.smarteyecctvintellij.config;

import com.study.smarteyecctvintellij.common.jwt.JwtRequestFilter;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Arrays;
import java.util.List;

//@Configuration : 설정 클래스 (Spring boot 실행될 때 같이 실행 된다.)
//@EnableWebSecurity : Spring Security에서 웹 보안 설정을 활성화 하는 어노테이션
@Slf4j
@Configuration
@EnableWebSecurity
public class SecurityConfig {
    // 생성자 주입 방식 : @Autowired 대신 사용 -> 불편성, 순환성 문제 해결
    private final JwtRequestFilter jwtRequestFilter;

    @Value("${cors.allowed-origins}")
    private String allowedOrigins;

    // 생성자에 JwtRequestFilter 주입
    public SecurityConfig(JwtRequestFilter jwtRequestFilter) {
        this.jwtRequestFilter = jwtRequestFilter;
    }

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, CorsConfigurationSource corsConfigurationSource) throws Exception {
        log.info("SecurityConfigChain 시작");
        http
                // 1. CORS 설정 (corsConfigurationSource() 별로도 생성)
                // 2. CORS를 설정한다는 것은 '출처가 다른 서버간의 리소스 공유'를
                //    허용한다는 의미-> (서버, 클라이언트 간의 출처가 다르다.)
                //    서로 다른 출처일 때 리소스 요청과 응답을 차단하는 정책
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                // CSRF 보호 비활성 ( JWT 토큰 사용 시 일반적으로 비활성)
                // CSRF : 사용자가 로그인 된 상태를 악용하여 악의적인 사이트가
                //        사용자의 권한으로 요청을 보내도록 만드는 공격
                //        JWT 토큰을 사용하면 CSRF의 위험이 없음
                .csrf(csrf -> csrf.disable())
                // Spring Security에서 Session 관리 필터 자체가 제거
//                .sessionManagement(sessionManagement -> sessionManagement.disable()) // 완전 제거 -> 조금 위험
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS)) //모듈은 살아 있음, 세션 생성 안함, JWT 사용 시 권장
                // 요청별 권한 설정
                .authorizeHttpRequests(authorizeRequests -> authorizeRequests
//                        .requestMatchers("/members/**").permitAll() // 멤버스 뒤 전부 허용
                                .requestMatchers("/members/login", "/members/register","/members/idChk", "/members/refreshToken").permitAll()
                                .requestMatchers("/error").permitAll()
                                .requestMatchers("/guestbook/**").permitAll()
                                // SSE 스트림: 쿼리파라미터 token으로 인증 (JwtRequestFilter에서 처리)
                                .requestMatchers("/api/notifications/stream").permitAll()
                                // Python AI 서버 낙상 감지 콜백 (내부 호출, JWT 없음)
                                .requestMatchers("/api/notifications/fall-event").permitAll()
                                // [김도희] AI/CCTV → 이벤트 로그 파이프라인 콜백 (JWT 없음, 내부 호출)
                                .requestMatchers("/api/events/ingest").permitAll()
                                .requestMatchers("/api/events/detection-callback").permitAll()
                                .requestMatchers("/api/camera/preview/**").permitAll()
                                // 업로드된 프로필 이미지 등 정적 파일 (마이페이지)
                                .requestMatchers("/uploads/**").permitAll()
                                .anyRequest().authenticated()
                ) // 허용한 URL만 통과 시킨다.-> 인터셉터
                .exceptionHandling(e -> e
                        .authenticationEntryPoint((request, response, authException) -> {
                            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                            response.setContentType("application/json;charset=UTF-8");
                            response.getWriter().write("{\"success\" : false, \"message\" : \"인증이 필요합니다.\"}");
                        })
                )
                // JWT 필터
                // 사용자 요청이 오면 jwtRequestFilter가 실행되어 JWT 토큰을 검증 후
                // 이상이 없으면 다음 필터로 진행
                // UsernamePasswordAuthenticationFilter 보다 앞에 삽입
                .addFilterBefore(jwtRequestFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration corsConfiguration = new CorsConfiguration();

        // 허용할 Origin, 메서드, 헤더, 인증 설정 -> 내가 허용할 놈을 아래 기입
        // *을 입력시 모두 통과를 의미
        // 리액트에서 넘어온다는 가장
        List<String> origins = Arrays.asList(allowedOrigins.split(","));
        corsConfiguration.setAllowedOrigins(origins);
        corsConfiguration.setAllowedMethods(Arrays.asList("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        corsConfiguration.setAllowedHeaders(Arrays.asList("*"));
        corsConfiguration.setAllowCredentials(true);

        // URL 패턴 기반으로 CORS 설정을 관리하는 저장소 생성
        UrlBasedCorsConfigurationSource urlBasedCorsConfigurationSource = new UrlBasedCorsConfigurationSource();
        // "/**" -> 모든 URL 경로에 적용, CORS 규칙 객체
        urlBasedCorsConfigurationSource.registerCorsConfiguration("/**", corsConfiguration);
        return urlBasedCorsConfigurationSource;
    }
}
