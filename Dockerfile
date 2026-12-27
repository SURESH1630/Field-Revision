FROM node:24-bookworm-slim AS client
WORKDIR /build/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm test && npm run build

FROM maven:3.9-eclipse-temurin-21 AS server
WORKDIR /build
COPY pom.xml ./
COPY src/ src/
COPY --from=client /build/web/dist/ web/dist/
RUN mvn -B -ntp clean verify

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=server /build/target/field-revision.jar app.jar
RUN mkdir /app/data && chown 10001:10001 /app/data
USER 10001:10001
ENV SERVER_ADDRESS=0.0.0.0
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
