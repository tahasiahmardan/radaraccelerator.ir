import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req } from '@nestjs/common';
import {
  createUserSchema,
  demoPasswordSchema,
  setUserProfilesSchema,
  setUserRolesSchema,
  setUserStatusSchema,
  updateUserSchema,
  userQuerySchema,
  type AdminUserDetail,
  type AdminUserPage,
} from '@radar/contracts';
import type { z } from 'zod';
import { clientIp, CurrentUser, type RadarRequest, type SessionUser } from '../../core/http.js';
import { RequireCapability } from '../access/capability.guard.js';
import { UsersAdminService } from './users-admin.service.js';

/** Admin › Users & Access. Reading needs users.view (the nav item); each write checks its own permission. */
@Controller('admin/users')
@RequireCapability('admin.users')
export class UsersAdminController {
  constructor(private readonly users: UsersAdminService) {}

  @Get()
  list(@Query({ schema: userQuerySchema }) query: z.output<typeof userQuerySchema>): Promise<AdminUserPage> {
    return this.users.list(query);
  }

  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string): Promise<AdminUserDetail> {
    return this.users.detail(id);
  }

  @Post()
  create(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Body({ schema: createUserSchema }) body: z.output<typeof createUserSchema>) {
    return this.users.create({ id: user.id, ip: clientIp(req) }, body);
  }

  @Patch(':id')
  update(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string, @Body({ schema: updateUserSchema }) body: z.output<typeof updateUserSchema>) {
    return this.users.update({ id: user.id, ip: clientIp(req) }, id, body);
  }

  @Put(':id/status')
  status(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string, @Body({ schema: setUserStatusSchema }) body: z.output<typeof setUserStatusSchema>) {
    return this.users.setStatus({ id: user.id, ip: clientIp(req) }, id, body.status);
  }

  @Put(':id/demo-password')
  demoPassword(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string, @Body({ schema: demoPasswordSchema }) body: z.output<typeof demoPasswordSchema>) {
    return this.users.setDemoPassword({ id: user.id, ip: clientIp(req) }, id, body.password);
  }

  @Put(':id/roles')
  roles(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string, @Body({ schema: setUserRolesSchema }) body: z.output<typeof setUserRolesSchema>) {
    return this.users.setRoles({ id: user.id, ip: clientIp(req) }, id, body.roles);
  }

  @Put(':id/profiles')
  profiles(@CurrentUser() user: SessionUser, @Req() req: RadarRequest, @Param('id', ParseUUIDPipe) id: string, @Body({ schema: setUserProfilesSchema }) body: z.output<typeof setUserProfilesSchema>) {
    return this.users.setProfiles({ id: user.id, ip: clientIp(req) }, id, body.profileIds);
  }
}
