# @agentsmd/preset-spring-java

[`@agentsmd/cli`](https://www.npmjs.com/package/@agentsmd/cli)의 Spring Boot 서버 프리셋입니다. Java로 쓰는 프로젝트용이고, Spring Boot 4(Spring Framework 7) 기준입니다.

```bash
npx @agentsmd/cli init --preset git,spring-java   # Git 규칙과 함께 (권장)
npx @agentsmd/cli init --preset spring-java       # Git 규칙 없이 Java·Spring 규칙과 프로젝트 방향 문서만
```

- 예제와 규칙이 `record`, `private final`, Lombok 같은 Java 문법을 전제합니다. Kotlin 프로젝트는 아직 지원하지 않습니다.
- 0.6 이하에서는 이름이 `spring`(`@agentsmd/preset-spring`)이었습니다.
- 구조·설정: 레이어 의존 방향, 생성자 주입, DTO 경계, `@ConfigurationProperties`, JSpecify
- 코드 규칙 검사: ArchUnit 테스트 `src/test/java/SpringCodingRulesTest.java`(필드 주입, `@Transactional` 위치, private 메서드의 `@Transactional`·`@Async`, `@Enumerated`·`@ManyToOne`·`@OneToOne` 설정, 엔티티 setter, 컨트롤러의 엔티티 요청·응답, `ServiceImpl`, Spring `Nullable`). 루트 패키지를 적을 필요가 없고, 기존 위반은 Java 프리셋의 기준선에 둡니다. 기준선 설정(`archunit.properties`)은 Java 프리셋이 설치합니다.
- 패키지 구조는 다루지 않습니다. 검사하지도 문서로 정하지도 않고 프로젝트 관례에 맡깁니다.
- JPA·트랜잭션: 엔티티 규칙, 지연 로딩과 N+1, `@Transactional`·`readOnly`, open-in-view, Flyway 마이그레이션
- API: 공통 응답 `ApiResponse`(`success`·`code`·`message`·`data`), URL·상태 코드, Bean Validation, `BusinessException`·전역 예외 처리, 페이징
- 테스트: `@WebMvcTest`·`MockMvcTester`, `@DataJpaTest`, `@MockitoBean`, Testcontainers `@ServiceConnection`
- Java 코드 규칙, 검증 명령, 포맷 설정은 넣지 않습니다. [Java 프리셋](https://www.npmjs.com/package/@agentsmd/preset-java)이 맡습니다. `--preset spring-java`만 적어도 `init`이 Java 프리셋을 먼저 설치합니다.
- Git 훅·GitHub 설정은 설치하지 않습니다. `AGENTS.md`는 고른 프리셋에 맞춰 만들어집니다.
