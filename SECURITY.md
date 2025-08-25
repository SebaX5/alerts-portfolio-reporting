# Security Policy

## Supported Versions

We release patches for security vulnerabilities. Which versions are eligible for receiving such patches depends on the CVSS v3.0 Rating:

| Version | Supported          |
| ------- | ------------------ |
| 1.x.x   | :white_check_mark: |
| < 1.0   | :x:                |

## Reporting a Vulnerability

Please report (suspected) security vulnerabilities to **[security@alerts-portfolio.com]**. You will receive a response from us within 48 hours. If the issue is confirmed, we will release a patch as soon as possible depending on complexity but historically within a few days.

## Security Measures

### Application Security
- Input validation with Zod schemas
- SQL injection prevention with TypeORM
- Rate limiting on API endpoints
- Environment variable validation
- Secure headers with Fastify plugins

### Infrastructure Security
- Docker containers with non-root users
- Network isolation with Docker networks
- Secrets management via environment variables
- Database connection encryption
- Redis AUTH when configured

### Development Security
- ESLint security rules
- Dependency vulnerability scanning
- Pre-commit hooks for code quality
- TypeScript strict mode

## Security Best Practices

### For Deployment
1. Use strong passwords for database and Redis
2. Enable SSL/TLS for all external connections
3. Configure firewall rules to restrict access
4. Regularly update dependencies
5. Monitor logs for suspicious activity
6. Use environment-specific configurations
7. Implement proper backup and recovery procedures

### For Development
1. Never commit secrets to version control
2. Use `.env.example` for documentation
3. Validate all external inputs
4. Follow principle of least privilege
5. Keep dependencies updated
6. Use security linting rules

## Vulnerability Disclosure Timeline

- **Day 0**: Vulnerability reported
- **Day 1-2**: Initial assessment and acknowledgment
- **Day 3-7**: Investigation and patch development
- **Day 7-14**: Testing and validation
- **Day 14**: Public disclosure and patch release

## Contact

For security-related questions or concerns, please contact:
- Email: security@alerts-portfolio.com
- For non-security issues, please use GitHub Issues